import amqp from 'amqplib';

let channel: amqp.Channel;

export const connectRabbitMQ = async() =>{
    try {
        const connection = await amqp.connect({
            protocol: 'amqp',
            hostname: process.env.RABBITmq_Host,
            port: 5672,
            username: process.env.RABBITmq_Username,
            password: process.env.RABBITmq_Password,
        });
        channel =  await connection.createChannel();
        console.log("✅ Connected to RabbitMQ");
    } catch (error) {
        console.log("RabbitMQ connection error:", error);
    }
}

export const publishToQueue = async(queueName: string, message: any) =>{
    if(!channel){
        console.log("Channel is not established");
        return;
    }
    await channel.assertQueue(queueName, {durable: true});
    channel.sendToQueue(queueName, Buffer.from(JSON.stringify(message)), {
        persistent: true,
    });
}