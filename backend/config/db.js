const mongoose = require("mongoose");

let listenersRegistered = false;

const connectDB = async () => {
    const mongoUri = (process.env.MONGO_URI || "").trim();

    if (!mongoUri) {
        throw new Error("MONGO_URI is not configured in environment variables.");
    }

    if (!listenersRegistered) {
        mongoose.connection.on("error", () => {
            console.error("[MongoDB] Connection error");
        });
        listenersRegistered = true;
    }

    await mongoose.connect(mongoUri, { family: 4 });
    console.log("MongoDB connected successfully");
};

module.exports = connectDB;
