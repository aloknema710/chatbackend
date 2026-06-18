import express from 'express';
import dotenv from 'dotenv';
import connectDB from './configs/db.js';
import chatRoutes from './routes/chat.js';
import cors from 'cors'
import { app, server } from './configs/socket.js';

dotenv.config();
connectDB()

// const app = express();


app.use(express.json())
app.use(cors())

app.use("/api/v1", chatRoutes)

const port = process.env.PORT
server.listen(port, ()=>{
    console.log(`Server is running on port ${port}`);
})