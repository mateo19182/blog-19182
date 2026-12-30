---
title: Training AI models with Ableton stock effects
summary: Using only Ableton's stock audio effects, I built some of the primitives for ML work, enough to train and run different AI models
date: 2026-12-29
tags:
  - ai
  - music
  - computers
draft: true
---

A while ago someone put [a language model inside a font](https://fuglede.github.io/llama.ttf/). I remember being really impressed, and when I saw [this post](https://x.com/divagr1925/status/2137576973618872464) of one running inside an mp4, I immediately got to work on finding the weirdest place you can run a LM on.

Turns out people have run language models in [CSS](https://github.com/Metrix187/qwennie), [Minecraft redstone](https://github.com/sammyuri/craftgpt), [FFmpeg filters](https://www.rajapatnaik.com/blog/2026/11/23/ffmpeg-language-model), [a spreadsheet](https://spreadsheets-are-all-you-need.ai/), [SQL](https://explainextended.com/2023/12/31/happy-new-year-15/), [a PDF](https://github.com/EvanZhouDev/llm.pdf), [a Game Boy Color](https://github.com/maddiedreese/gbc-transformer) and even [inside another language model](https://github.com/divagr18/QwenPU).

At some point in my life, I thought I was going to be a music producer, and spent an ungodly amount of hours in [Ableton](https://www.ableton.com/en/). While working on this, got the idea that audio effects can kind of work as ML primitives. At the end of the day, both are just math, just need to find a way to fit them, which worked much better than I expected!

<video controls preload="none" playsinline poster="/data/ableton/follow-one-token.webp" src="/data/ableton/follow-one-token.mp4" style="width:100%"></video>

A neural network is mostly lists of numbers being multiplied and added. Audio is also a list of numbers (48,000 per second in this case), and audio effects are math operations. This post will go over some of the clever tricks, most of them discovered by Claude, that make this possible.

## The set

Weights are saved as audio files, and input tokens are encoded into audio too. The output audio file after exporting can then be decoded into the result. Everything in between is done inside stock effects in Ableton (no plugins, no M4L[^1]). Each token takes 3.44 seconds of audio (this can definitely be optimised, currently it's a naive [one hot encoding](https://en.wikipedia.org/wiki/One-hot)).

![Part of the arrangement. Blue tracks are reverbs, red are saturators, grey ones add signals together. The green clips are the exported audio of the track above them](/data/ableton/live-tracks.webp "wide")

It has 713 tracks, with 313 [Hybrid Reverbs](https://www.ableton.com/en/live-manual/11/live-audio-effect-reference/#hybrid-reverb), 339 [Saturators](https://www.ableton.com/en/live-manual/11/live-audio-effect-reference/#saturator) and about a thousand Utilities.

You can [download the set](https://files.m19182.dev/ableton-story.zip) (15 MB, you need Live 11 Suite) and explore it. I really recommend turning the volume down, it's not made for human ears.

## Reverb

A [convolution](https://www.3blue1brown.com/lessons/convolutions) reverb works by taking a recording of a space (the [impulse response](http://legacy.spa.aalto.fi/projects/poririrs/) (IR)) and playing a copy of it for every sample of your sound, scaled by how loud that sample is. All those copies overlap and get added up, and the audio sounds as if it was in the place the IR was recorded.

You know what else is basically scaling and adding? Matmuls! So instead of having the IR of a room, you load the weights of the model there. The matrix is written as a WAV and dropped into Hybrid Reverb as the IR.

![A word goes in, gets convolved with the matrix, and the results show up on every 64th sample](/data/ableton/matrix-reverb-light.svg "wide")

One in every 64 samples is a useful number, the rest are rows half overlapped with the next one that get muted later.

![The same thing in Live. The orange waveform is a matrix from the first layer of the model](/data/ableton/live-matrix.webp "wide")

The whole model is a folder of impulse responses (13 minutes of them, counting delays and other misc).

<details markdown="1">
<summary>Some more detail on how this works</summary>

Convolution is $y[n] = \sum_i x[i]\,h[n-i]$. If $h$ holds each row of $W$ reversed, laid end to end, then at $n = 64k + 63$ the sum is row $k$ times $x$, which is exactly $(Wx)_k$.

There's a catch: the numbers go in packed together, but the results come out spread, one every 64 samples. So you can't plug the output straight into another reverb like this one. However, if you store the matrix by columns instead of rows, the opposite happens: spread numbers go in and packed ones come out. Transformers mostly use matrices in pairs, so the first goes by rows, the second by columns, and everything ends up packed again :)

Hybrid Reverb isn't a perfect convolver though. It multiplies the impulse response by a slow fade ($e^{-t/3.927}$, with $t$ in seconds), normalises its volume and comes out 2 samples late. Took a while to reverse engineer this, but easy to undo so the files are saved with the opposite fade.

</details>

## Distortion

Any self-respecting neural network needs some non-linearities, and distortion can do that.

The Saturator stock plugin has a mode called Digital Clip that with some adjustments can be used to build a [ReLU](https://en.wikipedia.org/wiki/Rectified_linear_unit), a gate (to remove the garbage from the reverb) and a comparator (subtract two signals, make the result absurdly loud and clip it, so you get +1 or -1 depending on which one was bigger).

### Multiplying two sounds

Reverb is not well suited to do [attention](https://bbycroft.net/llm), as that needs to multiply two things that change with every word, unlike the weights that are fixed[^2].

There is one old trick, if you can square things, [you can multiply them](https://en.wikipedia.org/wiki/Multiplication_algorithm#Quarter_square_multiplication)  ([babylonians](https://mathshistory.st-andrews.ac.uk/HistTopics/Babylonian_mathematics/) used this, as well as this curious [box from the 60s ](https://bitsavers.org/pdf/eai/tr-48/modules/Quarter-Square_Multiplier_Model_7.096_Mar63.pdf)). And a smooth distortion curve has a bit of a square in it. Run the sum and the difference of the two signals through the same curve, subtract the results, and what's left is the product. It takes four Saturators and precision isn't perfect, but good enough.

![One of the four Saturators of a multiplier. The bend in the curve does the multiplication](/data/ableton/live-multiply.webp "wide")

<details markdown="1">
<summary>The four saturators</summary>

With $u = a + b$ and $v = a - b$, you get $u^2 - v^2 = 4ab$. To get the squares out of a curve $f$, sit on a point $c$ of it and go a bit to each side:

$$f(c+\varepsilon u) + f(c-\varepsilon u) - f(c+\varepsilon v) - f(c-\varepsilon v) \approx \varepsilon^2 f''(c)\,(u^2 - v^2)$$

The odd terms cancel out, and if $f$ is a cubic around $c$ this is exact, there are no higher terms left. Medium Curve happens to be a cubic around 0.5. First attempt was with Analog Clip, which is a straight line until 0.72.

</details>

## Memory as a feedback loop

To write the next word the model has to look at the previous ones. Usually you keep them in memory (known as [KV cache](https://huggingface.co/blog/not-lain/kv-caching)), but Ableton doesn't have a memory you can easily write to.

What it has is return tracks, and you can send a return track to itself. The loop takes exactly one word plus one sample, so when a word comes back it lands next to the latest one. It's similar to the [tubes of mercury](https://en.wikipedia.org/wiki/Delay-line_memory) that [EDSAC](https://www.computerhistory.org/storageengine/edsac-computer-employs-delay-line-storage/) used in 1949 in some of the earliest digital computers.

![Every word pushes the previous ones a slot to the right](/data/ableton/kv-loop-light.svg "wide")

Words can't go round forever though. They move one sample on every lap, so after 64 laps they would run into the space of the next number. Before that happens, a gate mutes them. That's the context window: the model only remembers the last 64 tokens.

The delay in the loop is also a reverb. Its impulse response is 3.43 seconds of silence and then a single click, so whatever goes in comes out once, 3.43 seconds later:

![A layer's memory loop. That impulse response is silence and then a single click at the end: a 3.43 second delay](/data/ableton/live-loop.webp "wide")

## Choosing a word

At the end the model gives a score to each of the 512 tokens in its vocabulary, one after another on the same track. The next word is the one with the highest score (argmax), and getting it takes two steps.

First, find the highest score. The comparator from before can tell which of two numbers is bigger, and with a multiplier you can keep that one:

$$\max(a, b) = a + (b - a) \cdot \begin{cases} 1 & \text{if } b > a \\ 0 & \text{if not} \end{cases}$$

To do it for all 512, I compare the track with a copy of itself delayed by one score, so every position keeps the bigger of two neighbours. Then the same again with a delay of 2, and every position has the biggest of 4. With a delay of 4, the biggest of 8, and so on. After 9 rounds the last position has the biggest of all 512. This is a binary reduction tree, built out of delays.

![The last round of the tree, building up to the maximum in every word](/data/ableton/live-argmax.webp "wide")

Now I have the highest score, but not which token it belongs to. So a reverb repeats that maximum over all 512 positions, and another comparator checks every score against it. Only the winner is that high, so it turns into a click and the rest into silence. Where the click lands says which token it is, and it goes back to the start as the next input.

This is one word from start to finish:

![One word from start to finish, all exported from Live. The layers run one after another, only the first is shown](/data/ableton/one-token-light.svg "wide")

This is how it sounds:

<audio controls preload="none" src="/data/ableton/three-tokens.webm"></audio>

And this is a full story, each dot is a click and its height is the token's number (the prompt is in grey):

![The 60 tokens, with the prompt in grey. The height is the token's number, which is also how late in its frame it clicks](/data/ableton/story-roll-light.svg "wide")

Which reads:

> Once upon a time, there was a little girl named Lily. She loved to play outside in the sun. One day, she saw a big, red ball. She wanted to see what was inside.

I've not yet figured out how to do all operations I would have liked in Ableton. Softmax needs exponentials and a division, and the normalisation needs a square root. The model I used was trained from scratch on [TinyStories](https://arxiv.org/abs/2305.07759) using only operations that I knew I could do. That makes it a bit worse than the reference [Karpathy's stories260K](https://huggingface.co/karpathy/tinyllamas).

Took a lot of iterations to get this working, and had some annoying problems, like feedback loops and reverb tails that kept ringing when you start a second export, which made for very confusing results until I started reloading the set every time. Also tiny errors add up, and having one volume off by 0.016% was enough to fuck all up.

## Learning inside Ableton

If inference works, training should probably work in here too!

For this one the weights are sound, and they go around in a feedback loop, and each time they pass by they get corrected a bit. The dataset is also a WAV file, and the learning rate is an automation lane going down. Since the error is also a track, you can hear it get quieter as it learns.

Chose [MNIST](https://en.wikipedia.org/wiki/MNIST_database) (recognising handwritten digits) as it's a classic, with a small network (196 inputs, 32 neurons, 10 outputs).

It does real backpropagation, 7.5 times per second. This is how the error sounds in the first 6 seconds, and then 6 seconds after almost 20,000 digits:

<audio controls preload="none" src="/data/ableton/mnist-error.webm"></audio>

This set is [here](https://files.m19182.dev/ableton-mnist.zip) if you want to try it (6 MB with the 22,000 digits inside).

<details markdown="1">
<summary>Backpropagation with one multiplier and one reverb</summary>

Training needs three products: the weights times the input (forward), the transposed weights times the error (backward), and the error times the input (the update). They all use the multiplier from before, and what changes is the reverb around it.

- **Forward:** multiply the weights by the input repeated once per row, then add up each row, with a reverb whose impulse response is a flat box.
- **Backward:** multiply the weights by the error, held for a whole row, then add across rows, with a reverb that's a comb of clicks.
- **Update:** multiply the held error by the repeated input. No reverb afterwards, it already comes out in the same order as the weights.

Ableton tries to help you here, when a track is silent it puts its effects to sleep to save CPU, and they wake up one sample late. So the weights were slowly sliding out of place, one sample per image. The fix is a very quiet constant that keeps everyone awake.

</details>

It learned from 20,000 digits, and got **90.65%** on the test set. The same network in normal Python gets 90.35%, so Ableton matches it.

![Accuracy while learning. Live and numpy are almost the same line](/data/ableton/mnist-live-light.svg "wide")

And since the weights are sound, you can record them and watch it learn. Each square is what one of the 32 neurons looks for: orange is where it wants ink and blue where it doesn't. They start as noise, and end up looking for bits of strokes and curves (some of them never learn much).

![The weights of the 32 neurons while they learn, from noise to strokes and curves, recorded from the feedback loop in Live](/data/ableton/mnist-filters.webp "wide")

That's 49 minutes of audio, and it took Live about 2 hours to export. It's extremely inefficient! Ableton was never built for something like this. I ran it on a Linux server through [Wine](https://www.winehq.org/), and the agent writes the project files directly (an `.als` is just compressed XML) and talks to Live with a small script that sits where a MIDI controller would go. For the few things that can't be done that way, it looks at a virtual screen and clicks on the menus.

## A model made of echoes

The transformer works, but it's a bit forced. Most of the set is there for attention, which isn't something audio effects do naturally. So I tried going the other way: use a model that already looks like audio.

There's a family of models ([S4](https://arxiv.org/abs/2111.00396), [Hyena](https://arxiv.org/abs/2302.10866)) that replace attention with filters, and filters are what a DAW is made of. In this version, each layer remembers the previous words in two ways:

- **Two echoes.** A return track that feeds itself, but a bit quieter each time, so old words fade out instead of being erased. It's just a feedback delay! The model learns how long each echo lasts, and every layer ended up with a short one (up to 3 words) and a long one (14 to 26 words).
- **The last 4 words, exact.** The same matrix reverb from before, with silence in front of the matrix so that it answers one, two or three words later.

I trained it from scratch, gave it "Tom and Sue" and Ableton wrote:

> Tom and Sue were playing in the park. They saw a big tree with a big smile. They were very happy. They played

A tree with a big smile, sure. It's exactly what the same model writes in normal Python, token by token.

| | Attention | Echoes |
|---|---|---|
| Tracks | 713 | 615 |
| Audio per token | 3.44 s | 2.94 s |
| Parameters | 230k | 311k |
| Loss (lower is better) | 1.44 | 1.47 |

So it's cheaper to run, but not smarter: it's slightly worse even with more parameters, and with a similar size attention wins clearly (1.36).

<details markdown="1">
<summary>Two things that broke</summary>

**12 return tracks.** That's the maximum in Ableton. The first version had four echoes per layer and needed 21, and it crashed while loading. With two per layer it needs 11.

**Ties.** With "Once upon a time", at some point the two best words are almost tied (0.001 apart), which is too close for the comparator. In my simulation it picks a mix of both, and the text falls apart from there. So I have to admit "Tom and Sue" was chosen because it has no ties that close.

</details>

## What's next

There's a lot left to optimise. The one hot encoding wastes a lot of audio, and choosing a word should survive a tie.

If you have ideas for this, or want to make something with it, talk to me!

[^1]: Max for Live lets you write your own devices, so it would have been cheating. With it you can just run code.

[^2]: There are effects that multiply by an oscillator (ring modulation), or that follow the volume of another track, but afaik none that takes two signals and gives you the exact product.
