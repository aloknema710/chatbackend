import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import {createClient} from 'redis'
import userRoutes from "./routes/user.js";
import { connectRabbitMQ } from "./config/rabbitmq.js";
import cors from 'cors';

dotenv.config();

connectDB()

connectRabbitMQ()

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is missing in environment variables");
}

export const redisClient = createClient({
  url: process.env.REDIS_URL,
});

redisClient.connect().then(()=>{
    console.log("✅ Connected to Redis");}).catch((err)=>{
    console.error("Redis connection error:", err);
    })
    
    const app = express();
    app.use(cors());
app.use(express.json())
app.use("/api/v1",userRoutes)
const PORT = process.env.PORT;

app.listen(PORT,()=>{
    console.log(`Server is running on port ${PORT}`);
})