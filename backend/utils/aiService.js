
console.log("LOCAL QWEN AI SERVICE LOADED");

const OpenAI = require("openai");

const client = new OpenAI({
  baseURL: "http://127.0.0.1:8080/v1",
  apiKey: "local-qwen",
});

exports.generateAI = async (prompt) => {
  console.log("INSIDE GENERATE AI FUNCTION");
  console.log("QWEN REQUEST STARTED");

  try {
    const response = await client.chat.completions.create({
      model: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: 1024,
    });

    console.log("QWEN RESPONSE RECEIVED");

    return response.choices[0].message.content;
  } catch (error) {
    console.error("LOCAL QWEN ERROR:", error.message);
    throw error;
  }
};
