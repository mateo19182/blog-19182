---
title: Inference (and training) in Ableton
summary: Using only Ableton's stock audio effects, we can create most of the primitives for ML work.
date: 2026-12-29
tags:
  - ai
  - music
  - computers
draft: true
---

A while ago someone put [a language model inside a font](https://fuglede.github.io/llama.ttf/). I remember being really impressed, and when I saw [this post](https://x.com/divagr1925/status/2137576973618872464) of another one running inside an mp4, I immediately got to work on finding the weirdest place you can run a LM on.

some other examples, svgs, etc

I spend a lot of hours in [Ableton Live](https://www.ableton.com/en/live/), so the obvious question was: can it run there?

It can! This is a transformer with 230 thousand parameters, running on the effects that come with Live 11 Suite. No plugins and no Max for Live[^1]. I gave it "Once upon a time" and it wrote:

> Once upon a time, there was a little girl named Lily. She loved to play outside in the sun. One day, she saw a big, red ball. She wanted to see what was inside.

**[VIDEO: goes here once the final cut is ready]**

Not Shakespeare, but it's exactly what the same model writes in PyTorch, token by token[^2]. Each token takes 3.44 seconds of audio, so the story is about three and a half minutes long and Live needs around 35 to export it.

To be clear on what is happening where: a Python script trains the model and writes the Live set, with the weights saved as audio files, and another one reads the exported audio and turns it back into words. Everything in between (every multiplication, the attention, choosing the next word and feeding it back in) is done by Live. Also, I didn't build this by hand, an AI agent did most of the work. More on that [below](#who-built-this).

My objective with this post is to explain how it works to someone who has used a DAW *or* knows a bit about neural networks, without needing both. The maths is folded, skip it if you want.

## The set

![Part of the arrangement. Blue tracks are reverbs, red are saturators, grey ones add signals together. The green clips are the exported audio of the track above them](/data/ableton/live-tracks.webp "wide")

It has 713 tracks, with 313 Hybrid Reverbs, 339 Saturators and about a thousand Utilities. There are only 4 audio clips in the whole thing: a clock that ticks once per word, a start marker and two for the prompt. The rest of the sound is made by the set. Here blue tracks are reverbs, red ones are saturators and the grey ones just add things together (the green clips are only for looking, they're the exported audio of the track above).

You can [download the set](https://files.m19182.dev/ableton-story.zip) (15 MB, you need Live 11 Suite) and make it write the story yourself. Before opening it set the audio device to "No Device" and turn your volume down, it's too heavy to play live and it doesn't sound nice. The README inside explains how to export it and read the words.

A neural network is mostly lists of numbers being multiplied and added. Audio is also a list of numbers, 48,000 of them per second, so a word can be a burst of 64 samples. Now we need effects that do the right maths to it, and it turns out you only need two: a reverb and a distortion.

## A matrix is a reverb

A convolution reverb works by taking a recording of a space (the impulse response, a clap in a church for example) and playing a copy of it for every single sample of your sound, scaled by how loud that sample is. All those copies overlap and get added up, and it sounds like you are in the church.

Scaling and adding is also what multiplying by a matrix is. So instead of a church, you load the weights of the model. The matrix is written out one row after another, saved as a WAV and dropped into Hybrid Reverb.

![A word goes in, gets convolved with the matrix, and the results show up on every 64th sample](/data/ableton/matrix-reverb-light.svg "wide")

One in every 64 samples that come out is a number we want. The ones in between are rows half overlapped with the next one, and get muted later. This is the same thing in Live, the orange waveform is a matrix from the first layer:

![The same thing in Live. The orange waveform is a matrix from the first layer of the model](/data/ableton/live-matrix.webp "wide")

This is the part I like the most. Everything the model knows is in a folder of impulse responses (13 minutes of them, counting delays and other plumbing), and you could load them on a vocal if you wanted to.

<details markdown="1">
<summary>Why this works, and what Hybrid Reverb does to your matrix</summary>

Convolution is $y[n] = \sum_i x[i]\,h[n-i]$. If $h$ holds each row of $W$ reversed, laid end to end, then at $n = 64k + 63$ the sum is row $k$ times $x$, which is exactly $(Wx)_k$.

If you use the columns instead, a spread out input gives you a packed output. Transformers use matrices in pairs, so one of each kind can be chained without having to rearrange anything in the middle.

Hybrid Reverb isn't a perfect convolver though. We measured it: it multiplies the impulse response by a slow fade ($e^{-t/3.927}$, with $t$ in seconds), normalises its volume and comes out 2 samples late. All of it is predictable, so the files are saved with the opposite fade and the gain gets corrected with a Utility.

</details>

## Everything else is distortion

If you only multiply matrices, all the layers collapse into a single one. A network needs something non-linear in between, and in a DAW that is distortion.

Saturator has a mode called Digital Clip that leaves the sound alone until it hits the ceiling, and then cuts it flat. With that and some volume changes you can build:

- **ReLU**, the usual activation (negative numbers become zero): push the signal down so the negative part gets cut off, then bring it back up.
- **A gate**, that lets through only the samples you want. This is how the garbage from the reverb gets removed.
- **A comparison**: subtract two signals, make the result absurdly loud and clip it. You get +1 or -1 depending on which one was bigger.

### Multiplying two sounds

The hard one. In a reverb the weights are fixed, but attention needs to multiply two things that change with every word, and there's no "multiply" device in Live[^3].

The trick is old, analogue computers did it: if you can square things, you can multiply them. And a smooth distortion curve has a bit of a square hiding in it. Run the sum and the difference of the two signals through the same curve, subtract the results, and what's left is the product. It takes four Saturators in Medium Curve mode and it's precise to about 1 part in 100,000, honestly better than I would have expected from a distortion. This is one of the four, the bend in the curve is what does the multiplication:

![One of the four Saturators of a multiplier. The bend in the curve does the multiplication](/data/ableton/live-multiply.webp "wide")

<details markdown="1">
<summary>The four saturators</summary>

With $u = a + b$ and $v = a - b$, we know that $u^2 - v^2 = 4ab$. To get the squares out of a curve $f$, sit on a point $c$ of it and go a bit to each side:

$$f(c+\varepsilon u) + f(c-\varepsilon u) - f(c+\varepsilon v) - f(c-\varepsilon v) \approx \varepsilon^2 f''(c)\,(u^2 - v^2)$$

The odd terms cancel out, and if $f$ is a cubic around $c$ this is exact, there are no higher terms left. Medium Curve happens to be a cubic around 0.5. Our first attempt was with Analog Clip, which is a straight line until 0.72, so $f'' = 0$ and the answer was always nothing.

</details>

## Memory is a feedback loop

To write the next word the model has to look at the previous ones. Usually you keep them in memory (the KV cache), but Live doesn't have a memory you can write to.

What it has is return tracks, and you can send a return track to itself. That's how you'd do a dub delay: the sound goes round and round. Here the loop takes exactly one word *plus one sample*. When a word comes back it lands one sample later than the new one, right in the gap next to it.

![Every word pushes the previous ones a slot to the right](/data/ableton/kv-loop-light.svg "wide")

After 64 words they reach a gate that erases them, which gives the model a window of 64 tokens. There's one of these per layer, and a sixth that carries the chosen word back to the beginning. In Live it looks like this, an impulse response that is all silence and then a single click at the end, so a 3.43 second delay:

![A layer's memory loop. That impulse response is silence and then a single click at the end: a 3.43 second delay](/data/ableton/live-loop.webp "wide")

## Choosing a word

At the end the model gives a score to each of the 512 tokens it knows, and the highest one wins. In Live this is a knockout tournament: compare them in pairs, keep the biggest one, and after 9 rounds there's a champion. Then every score is compared against it, and only one is equal. This is the last round, you can see the maximum building up in every word:

![The last round of the tournament, building up to the maximum in every word](/data/ableton/live-argmax.webp "wide")

What comes out is silence with a single click. *When* it clicks tells you which word it is. That click goes into one last reverb, which has the 512 words of the vocabulary inside, and comes out as the 64 samples of the next word. And back to the start.

This is one word from start to finish, all exported from Live (the layers run one after another, only the first one is shown):

![One word from start to finish, all exported from Live. The layers run one after another, only the first is shown](/data/ableton/one-token-light.svg "wide")

This is how it sounds, three words with those tracks mixed together. Lower your volume, it's not pretty:

<audio controls preload="none" src="/data/ableton/three-tokens.webm"></audio>

And this is the full story, each dot is a click and its height is the token's number (the prompt is in grey):

![The 60 tokens, with the prompt in grey. The height is the token's number, which is also how late in its frame it clicks](/data/ableton/story-roll-light.svg "wide")

## A model that fits

You can't take any model and export it to Live. Softmax needs exponentials and a division, and the usual normalisation needs a square root. So this one was trained from scratch on [TinyStories](https://arxiv.org/abs/2305.07759) using only operations that a Saturator can do: ReLU for the attention and clipping to normalise.

That makes it a bit worse than [Karpathy's stories260K](https://huggingface.co/karpathy/tinyllamas), which is about the same size and what everyone uses for this kind of experiment. Loss is how surprised the model is by the real next token, so lower is better:

| Model | Loss |
|---|---|
| stories260K, with the same 64-token window | 1.350 |
| Same architecture, trained by us | 1.344 |
| The one that runs in Live | 1.411 |

<details markdown="1">
<summary>Everything that went wrong</summary>

It took six versions of the full set to get the right text. Some of my favourites:

**Live didn't finish loading.** The first version had around 200 clips with the patterns that open and close the gates, 1.5 GB of them, and it got stuck at 60%. Now there's a clock clip with one click per word, and each pattern is a reverb: click in, pattern out.

**Exports remember.** Feedback loops and reverb tails are still ringing when you start the next export. So the second test was always contaminated by the first one, which made for very confusing results until we started reloading the set every time.

**The first words.** At some point it wrote "Once upon a time**n soon happ upric**". Everything was working, only slightly wrong: the gates let through a tiny constant because the pattern's volume was off by 0.016%.

**One sample.** The memory loop has to be exact. A return track that feeds itself adds 1 sample of delay. If there's a reverb inside, it's 257, as Live processes audio in blocks of 256. And in the full set, it's 256. I don't have a good explanation for that last one, it was measured. With the wrong number the memories came back in the wrong slot and got erased, with the right one it wrote about the little girl.

</details>

## Learning inside Live

So Live can run a network that was trained somewhere else. Can it train one?

The weights were inside of the reverbs, and you can't change an impulse response while the song plays. So for this one **the weights are sound**. They go around in a feedback loop, like the memory from before, and each time they pass by they get corrected a bit.

The task is the classic one, [MNIST](https://en.wikipedia.org/wiki/MNIST_database), recognising handwritten digits. It's a small network (196 inputs, 32 neurons, 10 outputs) in a set with 235 tracks. It sees an image, guesses, compares with the answer and updates its weights with real backpropagation, 7.5 times per second. Some things that I really enjoyed:

- The dataset is a WAV file. The pixels are 8-bit and so is the audio, with the right answers in the same file.
- The learning rate is an automation lane going down.
- The error is a track, so you can hear it learn: it gets quieter.

These are its first 6 seconds, and then 6 seconds after almost 20,000 digits:

<audio controls preload="none" src="/data/ableton/mnist-error.webm"></audio>

This set is [here](https://files.m19182.dev/ableton-mnist.zip) if you want to try it (6 MB with the 22,000 digits inside).

<details markdown="1">
<summary>Backpropagation with one multiplier and one reverb</summary>

Training needs three products: the weights times the input (forward), the transposed weights times the error (backward), and the error times the input (the update). Since the weights are now a signal, they all use the multiplier from before, and what changes is the reverb around it.

- **Forward:** multiply the weights by the input repeated once per row, then add up each row, with a reverb whose impulse response is a flat box.
- **Backward:** multiply the weights by the error, held for a whole row, then add across rows, with a reverb that's a comb of clicks.
- **Update:** multiply the held error by the repeated input. No reverb afterwards, it already comes out in the same order as the weights.

ReLU's derivative is a gate controlled by a comparison. Shrinking the images to 14×14 was harder than any of this, as the pixels have to be moved around without crashing into each other: 10 stages, each one moving some of them by a power of two.

Live also tries to help you here. When a track is silent it puts its effects to sleep to save CPU, and they wake up one sample late. So the weights were slowly sliding out of place, one sample per image. The fix is a very quiet constant that keeps everyone awake.

</details>

It learned from 20,000 digits, seeing each one only once, and then took a test with 2,000 it had never seen. It got **90.65%** right! The same network in numpy gets 90.35%, so they're basically tied, and they give the same answer 97% of the time.

![Accuracy while learning. Live and numpy are almost the same line](/data/ableton/mnist-live-light.svg "wide")

And since the weights are sound, you can record them and watch it learn. Each square is what one of the 32 neurons looks for: orange is where it wants ink and blue where it doesn't. They start as noise, and end up looking for bits of strokes and curves (some of them never learn much).

![The weights of the 32 neurons while they learn, from noise to strokes and curves, recorded from the feedback loop in Live](/data/ableton/mnist-filters.webp "wide")

That's 49 minutes of audio, and it took Live about 2 hours to export. It's not a great score for MNIST (any decent network goes over 98%), but this one is tiny, sees every digit once and is made of reverbs.

It took three tries. In the first one it was learning perfectly until digit 11,861, and then went back to guessing. The second went silent after 1,815. The most likely reason is that we were exporting too early: if Live hasn't finished reading a file, the part it's missing is just silence, with no warning. And without the clock, nothing in the set knows when to do anything. For the third one we waited until everything was loaded, and it had no gaps.

## Who built this

An AI agent (Claude) did most of it. I had the idea, steered and asked for things, and it did the maths, the code and the debugging. From the first message to "there was a little girl" it took about 13 hours, most of them overnight.

What I find interesting is that Live isn't made for this at all. It's running on a server with no screen, on Linux through [Wine](https://www.winehq.org/). The agent writes the project files directly (an `.als` is just compressed XML), talks to Live with a small script that sits where a MIDI controller would go, and for the few things that can't be done that way, it looks at a virtual screen and clicks on the menus.

The way of working was also nice to see. It would measure what a device really does, write a simulation of it, build the network there, and only then go to Live and check that both match. Most of the surprises in this post came from that last step.

## What's next

**Karpathy's own weights.** This model was made to fit in Live, which is a bit of a cheat. I'd like to run stories260K as it is, softmax and all. The missing maths can be approximated with more clipping and more multipliers, but it would need something like 5 to 10 times the devices, and I'm not sure if the softmax can be precise enough.

**A model made of filters.** Going the other way: instead of forcing a transformer into a DAW, use a model that already looks like one. Most of this set is there for attention. There's a family of models ([S4](https://arxiv.org/abs/2111.00396), [Hyena](https://arxiv.org/abs/2302.10866)) that replace it with long convolutions, and a long convolution is... a reverb. It should need far fewer tracks, the question is how much worse it would write.

## Other stuff

If you like this, there's a whole genre of it: [GPT-2 in a spreadsheet](https://www.tomshardware.com/tech-industry/artificial-intelligence/chatgpts-ancestor-gpt-2-jammed-into-125gb-excel-sheet-llm-runs-inside-a-spreadsheet-that-you-can-download-from-github), [a chatbot in Minecraft](https://github.com/sammyuri/craftgpt), [TinyStories in FFmpeg filters](https://www.rajapatnaik.com/blog/2026/11/23/ffmpeg-language-model) or [all of these cursed experiments](https://github.com/alesha-pro/weird-silicon). There's also [a paper](https://arxiv.org/abs/2309.05595) arguing that Live is Turing complete. I didn't find anyone running a neural network on a DAW's own effects before, but if you know of one please tell me!

It's completely useless, of course. But I've been using reverbs for years and never thought of them as a matrix multiplication, and now I can't unsee it.

If you have ideas for this, or want to make something with it, talk to me!

[^1]: Max for Live lets you write your own devices, so it would have been cheating. With it you can just run code.

[^2]: 56 tokens, always picking the most likely one. A token here is a piece of a word: "outside" is "out", "s", "id" and "e".

[^3]: There are effects that multiply by an oscillator (ring modulation), or that follow the volume of another track, but afaik none that takes two signals and gives you the exact product.
