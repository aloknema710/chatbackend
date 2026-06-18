import axios from "axios";
import TryCatch from "../configs/TryCatch.js";
import type { AuthenticatedRequest } from "../middleware/isAuth.js";
import { Chat } from "../models/chat.js";
import { Messages } from "../models/Messages.js";
import { getRecieverSocketId,io } from "../configs/socket.js";

export const createNewChat = TryCatch(async(req:AuthenticatedRequest,res)=>{
    const userId = req.user?._id;
    const { otherUserId } = req.body;

    if(!otherUserId){
        res.status(400).json({
            message: "otherUserId is required"
        })
        return;
    }

    const existingChat = await Chat.findOne({
        users: { $all:[userId, otherUserId], $size: 2},
    })

    if(existingChat){
        res.status(200).json({
            message: "Chat already exists",
            chatId: existingChat._id
        })
        return;
    }

    const newChat = await Chat.create({
        users: [userId, otherUserId]
    })

    res.status(201).json({
        message: "New chat created",
        chatId: newChat._id
    })
})

export const getAllChats = TryCatch(async(req:AuthenticatedRequest, res)=>{
    const userId = req.user?._id;
    if(!userId){
        res.status(400).json({
            message: "Unauthorized User Id Missing"
        })
        return;
    }

    const chats = await Chat.find({users: userId}).sort({updatedAt: -1});
    const chatWithUserData = await Promise.all(
        chats.map(async(chat)=>{
            // const otherUserId = chat.users.find((id) => id !== userId)
            const otherUserId = chat.users.find(
            (id) => id.toString() !== userId.toString()
            );

            const unseenCount = await Messages.countDocuments({
                chatId: chat._id,
                sender: {$ne: userId.toString()},
                // seen: false
                seen: false
            });
            // console.log("unseencount:", unseenCount);
            try {
                const {data} = await axios.get(`${process.env.USER_SERVICE}/api/v1/user/${otherUserId}`)
                return{
                    user: data.user ?? data,
                    chat:{
                        ...chat.toObject(),
                        latestMessage: chat.latestMessage || null,
                        unseenCount
                    }
                }
            } catch (error) {
                console.log("Error fetching user data:", error);
                return{
                    user: {_id: otherUserId, name: "Unknown"},
                    chat:{
                        ...chat.toObject(),
                        latestMessage: chat.latestMessage || null,
                        unseenCount
                    }
                }
            }
        }));

    res.status(200).json({
        message: "Chats fetched successfully",
        chats: chatWithUserData
    })
})

export const sendMessage = TryCatch(async(req:AuthenticatedRequest, res)=>{
    // Implementation for sending message
    const senderId = req.user?._id;
    const { chatId, text } = req.body;

    const imageFile = req.file;

    if(!senderId){
        res.status(401).json({
            message: "Unauthorized"
        })
        return
    }

    if(!chatId){
        res.status(400).json({
            message: "chatId is required"
        })
        return;
    }

    if(!text && !imageFile){
        res.status(400).json({
            message: "Either text or image is required"
        })
        return;
    }

    const chat = await Chat.findById(chatId)

    if(!chat){
        res.status(404).json({
            message: "Chat not found"
        })
        return;
    }

    const isUserInChat = chat.users.some((userId) =>
        userId.toString() === senderId.toString()
    );

    if(!isUserInChat){
        res.status(403).json({
            message: "You are not a participant of this chat"
        })
        return;
    }

    const otherUserId = chat.users.find((userId)=>
        userId.toString() !==  senderId.toString()
    )

    if(!otherUserId){
        res.status(400).json({
            message: "Invalid chat participants"
        })
        return;
    }

    //socket

    const recieverSocketId = getRecieverSocketId(otherUserId.toString())
    let isRecieverInChatRoom = false

    if(recieverSocketId){
        const recieverSocket = io.sockets.sockets.get(recieverSocketId)
        if(recieverSocket && recieverSocket.rooms.has(chatId)) isRecieverInChatRoom = true;
    }

    let messageData: any = {
        chatId: chatId,
        sender: senderId,
        seen: isRecieverInChatRoom,
        seenAt: isRecieverInChatRoom ? new Date() : undefined,
    };

    if(imageFile){
        messageData.image = {
            url: imageFile.path,
            publicId: imageFile.filename
        };
        messageData.messageType = "image";
        messageData.text = text || "";
    } else{
        messageData.text = text;
        messageData.messageType = "text";
    }

    const message = new Messages(messageData);
    const savedMessage = await message.save();

    const latestMessageText = imageFile ? "Image" : text;

    await Chat.findByIdAndUpdate(chatId, {
        latestMessage: {
            text: latestMessageText,
            sender: senderId,
            
        },
        updatedAt: new Date()
    }, {new: true});

    // emit to sockets
    io.to(chatId).emit("newMessage",savedMessage)

    if(recieverSocketId){
        io.to(recieverSocketId).emit("newMessage",savedMessage)
    }

    const senderSocketId = getRecieverSocketId(senderId.toString())
    if(senderSocketId){
        io.to(senderSocketId).emit("newMessage",savedMessage)
    }

    if(isRecieverInChatRoom && senderSocketId){
        io.to(senderSocketId).emit("messagesSeen",{
        chatId: chatId,
        seenBy: otherUserId,
        messageIds: [savedMessage._id]
        })
    }
    res.status(201).json({
        message: savedMessage,
        sender: senderId
    });
});

export const getMessagesByChat = TryCatch(
    async(req: AuthenticatedRequest, res) =>{
        const userId = req.user?._id
        const { chatId } = req.params;
        if(!userId){
            res.status(401).json({
                message: "Unauthorized"
            })
            return;
        }
        if(!chatId){
            res.status(400).json({
                message: "chatId is required"
            })
            return;
        }

        const chat = await Chat.findById(chatId);
        if(!chat){
            res.status(404).json({
                message: "Chat not found"
            })
            return;
        }

        const isUserInChat = chat.users.some((Id) =>
            Id.toString() === userId.toString()
        );

        if(!isUserInChat){
            res.status(403).json({
                message: "You are not a participant of this chat"
            })
            return;
        }

        const messagesToMarkSeen = await Messages.find({
            chatId: chatId,
            sender: { $ne: userId },
            seen: false
        });

        await Messages.updateMany({
            chatId: chatId,
            sender: { $ne: userId },
            seen: false
        },{
            seen: true,
            seenAt: new Date()
        });

        const messages = await Messages.find({ chatId }).sort({ createdAt: 1 });
        const otherUserId = chat.users.find((id)=>id!== userId);

        try {
            const {data} = await axios.get(`${process.env.USER_SERVICE}/api/v1/user/${otherUserId}`)
            if (!otherUserId) {
                res.status(400).json({
                message: "No other user"
                })
                return;
            } 

                // socket
            if(messagesToMarkSeen.length > 0){
                const otherUserSocketId = getRecieverSocketId(otherUserId. toString())
                if(otherUserSocketId){
                io.to(otherUserSocketId).emit("messagesSeen",{
                    chatId: chatId,
                    seenBy: userId,
                    messageIds: messagesToMarkSeen.map((msg)=>msg._id)

                    })
                }
            }

            res.status(200).json({
                messages,
                user: data.user ?? data,
            });

        } catch (error) {
            console.log("Error fetching user data:", error);
            res.status(200).json({
                messages,
                user: {_id: otherUserId, name: "Unknown"},
            });            
        }
    }
)