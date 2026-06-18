import { publishToQueue } from "../config/rabbitmq.js";
import TryCatch from "../config/TryCatch.js";
import { redisClient } from "../index.js";
import { User } from "../models/User.js";
import { generateToken } from "../config/generateToken.js";
import type { AuthenticatedRequest } from "../middleware/isAuth.js";

export const loginUser = TryCatch(async(req, res)=>{
    const {email} = req.body
    const rateLimitKey = `otp:ratelimit:${email}`
    const rateLimit = await redisClient.get(rateLimitKey)
    if(rateLimit){
        res.status(429).json({
            message: "Too many requests. Please wait before requesting another OTP."
        })
        return
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    const otpKey = `otp:${email}`
    await redisClient.set(otpKey, otp, {
        EX: 300
    })
    await redisClient.set(rateLimitKey, "true", {
        EX: 60
    })
    const message = {
        to: email,
        subject: "Your OTP Code",
        body: `Your OTP code is ${otp}. It is valid for 5 minutes.`,
    }
    await publishToQueue('send-otp', message)
    res.status(200).json({
        message: "OTP sent successfully to your email."
    })
})

export const verifyUser = TryCatch(async(req, res)=>{
    const{email, otp:enteredOtp} = req.body
    if(!email|| !enteredOtp){
        res.status(400).json({
            message: "Email and OTP are required"
        })
        return
    }

    const otpKey = `otp:${email}`
    const storedOtp = await redisClient.get(otpKey)
    if(!storedOtp|| storedOtp !== enteredOtp){
        res.status(400).json({
            message:"Invalid or Expired otp"
        })
        return
    }
    await redisClient.del(otpKey)
    let user = await User.findOne({email})
    if(!user){
        const name = email.slice(0, 8)
        user = await User.create({name, email})
    }

    const token = generateToken(user)
    res.json({
        message: "User verified successfully",
        user,
        token
    })
})

export const myProfile = TryCatch(async(req:AuthenticatedRequest, res)=>{
    const user = req.user

    res.json({
        message: "User profile retrieved successfully",
        user
    })
})


export const updateName = TryCatch(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
        return res.status(401).json({
            message: "Unauthorized"
        })
    }

    const user = await User.findById(req.user._id)

    if (!user) {
        return res.status(404).json({
            message: "User not found"
        })
    }

    user.name = req.body.name
    await user.save()

    res.json({
        message: "Name updated successfully",
        user
    })
})

// export const updateName = TryCatch(async(req:AuthenticatedRequest, res)=>{
//     const user = await User.findById(req.user?._id)
//     if(!user){
//             res.status(404).json({
//             message: "Please Login",
//             user
//         })
//     }else{
//         user.name = req.body.name
//         await user.save()
//     }
// })


export const getAllUsers = TryCatch(async(req:AuthenticatedRequest, res)=>{
    const users = await User.find()
    res.json({
        message: "Users retrieved successfully",
        users
    })
})

export const getAUser = TryCatch(async(req:AuthenticatedRequest, res)=>{
    const user = await User.findById(req.params.id);
    res.json({
        message: "User retrieved successfully",
        user
    })
})