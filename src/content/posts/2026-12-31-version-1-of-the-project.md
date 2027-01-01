---
title: "Version 1 of the project"
description: "First iteration of the assistant with it's first tool."
date: 2026-12-31
status: in-progress
tags: ["feature"]
---

Since I had previously created some demos to figure out the model, give the model a voice and connect it to a Tauri app, I now had knowledge to go on and start on the first iteration of the actual assistant.

# Changes since the demo

There were a couple of things I noticed in the demo that could already be optimised on the first version of the assistant.

## Voice replies

First off was the way the audio for the voice reply was created and played
 
Before, the function was a Tauri command which created the voice every time a new message was sent and created an audio file. It was invoked in the frontend with the result which was also sent from the backend to the frontend.

Now, the `speak_text` function is no longer a Tauri command. First of all the voice is loaded once instead of every time a new message is sent. This is done through a function that is called first thing when the project launches and returns the voice into a variable, this variable is then globally managed within the file.

```rs
fn load_voice() -> OfflineTts {
    let mut config = OfflineTtsConfig::default();

    config.model.vits.model = Some("../models/vits-piper-en_GB-alba-medium/en_GB-alba-medium.onnx".to_string());
    config.model.vits.tokens = Some("../models/vits-piper-en_GB-alba-medium/tokens.txt".to_string());
    config.model.vits.data_dir = Some("../models/vits-piper-en_GB-alba-medium/espeak-ng-data".to_string());

    return OfflineTts::create(&config).expect("could not loade voice");
}
```

The `speak_text` function is now called at the end of the `ask_malis` function with the reply it receives from the model.

## The model

This is a small change but a helpful one for development. Instead of having one personality called `malis`, I now have two, `malis-4b` and `malis-9b`. Since I have both the _qwen3.5:4b_ and the _qwen3.5:9b_ model installed, I can do the testing with both and see which one has the best speed-to-quality ratio.

I am also constantly working on the `Modelfile` to get to a good personality that knows what to do and feels nice to work with. Setting up the personality correctly also matters when it comes to tools (see next section) if they are not mentioned the assistant will not use them.

# New feature: the first tool

I only added one new feature for now, which is the ability to search for information on the internet.

The web searches are done through a service called **Tavily** which, on its free tier, offers up to 1000 api calls per month. On top of that it has an option to "_pay as you go_" meaning you pay extra for each api call you make, this comes out to $0.008 per call.

The data is fetched in the same way as it is from the model. The service gets fed the options which in my case are the `query` and the maximum amount of results (`max_results`) which is set to 3. The data is stored in a result that is later used to filter out the useful information, the `title`, `url` and the `content`.

**The `web_search` function**:

```rs
async fn web_search(query: &str) -> Result<String, String> {
    println!("{}", query);

    let api_key = std::env::var("TAVILY_API").map_err(|e| e.to_string())?;

    let body = serde_json::json!({
        "query": query,
        "max_results": 3,
    });

    let response = reqwest::Client::new()
        .post("https://api.tavily.com/search")
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let data: serde_json::Value = response.json().await.map_err(|e| e.to_string())?;

    println!("{:#?}", data);

    let results = data["results"].as_array().cloned().unwrap_or_default();

    let mut text = String::new();

    for item in results {
        let title = item["title"].as_str().unwrap_or("");
        let url = item["url"].as_str().unwrap_or("");
        let content = item["content"].as_str().unwrap_or("");

        text.push_str(&format!("Title: {}\nURL: {}\nContent: {}\n", title, url, content));
    }

    Ok(text)
    // return "it is 1000 degrees in poperinge and it is pouring apple juice".to_string();
}
```

Inside of the `ask_malis` function the reply from the model is first requested, if it knows the answer that reply is used to generate the audio that goes back to the user. If the model does not know the answer it decides which tool to use (depending on the personality it got). That tool is then called and the information it gets from that is used to formulate an answer to the user's question.

**Loop inside the `ask_malis` function**:

```rs
for _ in 0..5 {
    let data = call_model(&messages).await?;

    let reply = data["message"].clone();

    let calls = reply["tool_calls"].as_array().cloned().unwrap_or_default();

    if calls.is_empty() {
        return_message = reply["content"].as_str().unwrap_or("No answer").to_string();
        break;
    } else {
        messages.push(reply);

        for call in calls {
            let call_name = call["function"]["name"].as_str().unwrap_or("");
            let call_query = call["function"]["arguments"]["query"].as_str().unwrap_or("");

            let result = match call_name {
                "web_search" => web_search(call_query).await.unwrap_or_else(|e| format!("Search failed: {}", e)),
                _ => "Unknown tool".to_string(),
            };

            messages.push(serde_json::json!({
                "role": "tool",
                "tool_name": call_name,
                "content": result,
            }));
        }
    }
}
```

Finally the answer is given to the `speak_text` function so the user gets an audio reply.
