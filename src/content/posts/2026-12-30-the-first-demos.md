---
title: "The first demos"
description: "Setup the basic functionality"
date: 2026-12-30
status: in-progress
tags: ["demo", "feature"]
---

Since I now have everything I need to start working on the project I decided to get started. I already handled a couple things during these first two tryouts:

1. I chose a model and set it up.
2. Made communication with the model possible.
3. Gave the model a voice so it could talk back instead of only writing out its answers.
4. Gave its interface a little makeover.

These tryouts were meant for me to see if I was able to do everything to at least get the assistant working. This was important to figure out before starting on the actual project.

# The model

For the model I chose to go for an Ollama model. They are easy to install and run fully local.  
I had to find a good balance between model quality and model size because for a voice assistant responses should be smooth and feel natural.

I compared the performance of 2 models, `qwen3.5:4b` and `qwen3.5:9b`. While the performance of the `9b` model was better, the speed of the `4b` model was double. For now I will stick to the `4b` model, if I start noticing a decline in its reliability as it gets more tools I might switch tot he `9b` version since the speed was not too slow to be bad.

> **The difference between the models**:  
> `4b` stands for 4 billion parameters, while `9b` stands for 9 billion parameters.  
> The `4b` model uses only half the memory, but the `9b` model is better at executing complex tasks.

# Communication with the model

Since the app is built on the Tauri framework, I am using Rust for the backend and chose Svelte (with Sveltekit) for the frontend. To create a connection between the app and the model I created a Tauri command in `lib.rs` that requests the response from a model of my choosing with the message I sent as a parameter.

I also had to install one package through `cargo` for this to work. It is called **`reqwest`**.

**The command to install the package**:

```bash
cargo add reqwest --features json
```

**The Tauri command**:

```rs
#[tauri::command]
async fn ask_malis(message: String) -> Result<String, String> {
    println!("i was invoked");

    let interaction = serde_json::json!({
        "model": "malis",
        "messages": [{"role": "user", "content": message}],
        "stream": false,
        "think": false
    });

    let response = reqwest::Client::new()
        .post("http://localhost:11434/api/chat")
        .json(&interaction)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let data: serde_json::Value = response.json().await.map_err(|e| e.to_string())?;

    println!("{:#?}", data);

    let return_message = data["message"]["content"].as_str().unwrap_or("No answer").to_string();

    Ok(return_message)
}
```

The final line of the command returns the response (filtered down to only the content). This then needs to get into the interface (the frontend) in some way.

I did this by **_invoking_** the command upon form submission in the frontend. This is also where you pass the command the necessary parameters.

The result is stored in a global variable that is declared using a "state-**rune**" meaning it updates everywhere as soon as the variable's value changes.

**The variable declaration**:

```ts
let res = $state("");
```

**Invoking the command**:

```ts
res = await invoke("ask_malis", { message: message });
```

# Giving the model a voice

Since this is supposed to be a voice assistant, the voice is an important part of the project.

I first tried it out with the built-in Windows screen reader voice, this was obviously not a viable option for the final voice since it sounds very robotic.  
The next voice I tried comes from [Piper](https://rhasspy.github.io/piper-samples/#en_GB-alba-medium). After I had made the decision of which voice I want to use, I downloaded it from the [Sherpa-onnx GitHub](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).

With the unpacked voice files I started on creating the Tauri command that would read out the reply received from the model.  
It generates an audio file that contains the text-to-speech version of the model's response. Once the audio file is finished, it reads it out loud.

For this I also needed some packaged, Sherpa-onnx which turns the reply into audio and Rodio which allows me to play the audio through the speakers of the device. For Sherpa-onnx I needed a specific version for the way I am implementing the voice, the later version removed this.

**Installing the necessary packages**:

```bash
cargo add sherpa-onnx@=1.13.8
```

```bash
cargo add rodio
```

**Speak command**:

```rs
#[tauri::command]
async fn speak_text (text: String) {
    let mut config = OfflineTtsConfig::default();

    config.model.vits.model = Some("../models/vits-piper-en_GB-alba-medium/en_GB-alba-medium.onnx".to_string());
    config.model.vits.tokens = Some("../models/vits-piper-en_GB-alba-medium/tokens.txt".to_string());
    config.model.vits.data_dir = Some("../models/vits-piper-en_GB-alba-medium/espeak-ng-data".to_string());

    let tts = OfflineTts::create(&config).expect("could not loade voice");

    let audio = tts.generate_with_config(&text, &GenerationConfig::default(), None::<fn(&[f32], f32) -> bool>).expect("could not make audio");

    println!("saved: {}", audio.save("../test.wav"));

    let speaker = rodio::DeviceSinkBuilder::open_default_sink().expect("there is no speaker");
    let file = std::io::BufReader::new(std::fs::File::open("../test.wav").expect("no audio file found"));

    let player = rodio::play(speaker.mixer(), file).expect("didnt say a word");

    player.sleep_until_end();
}
```

This command also had to be invoked from the frontend, this happens in a speak function that is called from the form event handler. It takes the result received from the `ask_malis` invoke and uses that as the text to convert to audio.

```ts
const speak = (text: string) => {
    invoke("speak_text", { text: text });
};
```

# Interface makeover

I kept it simple for now, the input is still on the screen as I still need to add the speech-to-text feature as input. Besides that you see the stereotypical JARVIS inspired spinning circles with the name of the assistant.
