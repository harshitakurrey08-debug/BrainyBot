const mongoose = require("mongoose");

let listenersRegistered = false;

const connectDB = async () => {
    const mongoUri = (process.env.MONGO_URI || "").trim();

    if (!mongoUri) {
        throw new Error("MONGO_URI is not configured in environment variables.");
    }

    if (!listenersRegistered) {
        mongoose.connection.on("error", (err) => {
            console.error("[MongoDB] Connection error:", err?.name || "Error");
        });
        listenersRegistered = true;
    }

    try {
        await mongoose.connect(mongoUri, {
            family: 4,
        });

        console.log("MongoDB connected successfully");
    } catch (error) {
        console.error("MongoDB connection failed:", error?.name || "Error");
        throw error;
    }
};

module.exports = connectDB;
