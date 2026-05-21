import "dotenv/config";
import mongoose from "mongoose";

const uri = process.env.MONGO_URI;
if (!uri) {
  console.error("MONGO_URI is not defined in environment");
  process.exit(1);
}

(async () => {
  try {
    const conn = await mongoose.connect(uri);
    console.log("Connected to MongoDB:", conn.connection.host);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("Connection error:", err.message);
    if (err.reason) console.error(err.reason);
    process.exit(1);
  }
})();
