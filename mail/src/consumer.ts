import amqp from 'amqplib';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config()
export const startSendOtpConsumer = async() =>{
    try {
        const connection = await amqp.connect({
            protocol: 'amqp',
            hostname: process.env.RABBITmq_Host,
            port: 5672,
            username: process.env.RABBITmq_Username,
            password: process.env.RABBITmq_Password,
        });
        console.log("USER:", process.env.SMTP_USER);
        console.log("PASSWORD:", process.env.SMTP_PASS ? "LOADED" : "MISSING");

        const channel = await connection.createChannel()
        const queueName = "send-otp"
        await channel.assertQueue(queueName, {durable: true})
        console.log('✅ Mail Service Consumer Started listening for otp emails')
        channel.consume(queueName,async(msg)=>{
            if(msg){
                try {
                    console.log(JSON.parse(msg.content.toString()));
                    const {to, subject, body} = JSON.parse(msg.content.toString());
                    const transporter = nodemailer.createTransport({
                        host: "smtp.gmail.com",
                        port: 465,
                        secure: true,
                        auth:{
                            user: process.env.SMTP_USER,
                            pass: process.env.SMTP_PASS
                        }
                    })
                    await transporter.sendMail({
                        from: `"Chat App" <${process.env.SMTP_USER}>`,
                        to: to,
                        subject: subject,
                        text: body
                    });


                    console.log(`✅ OTP Email sent to ${to}`)
                    channel.ack(msg)
                } catch (error) {
                    console.log('Error in sending OTP email', error);
                }
            }
        })
    } catch (error) {
        console.log('failed to start rabbitmq consumer', error);
    }
}