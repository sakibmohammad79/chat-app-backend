import { prisma } from "../../../lib/prisma";
import type { AuthSocket } from "../socket.types";

const messageSelect = {
  id: true,
  content: true,
  type: true,
  isDeleted: true,
  isEdited: true,
  createdAt: true,
  updatedAt: true,
  sender: {
    select: { id: true, name: true, avatar: true },
  },
  replyTo: {
    select: {
      id: true,
      content: true,
      isDeleted: true,
      sender: { select: { id: true, name: true } },
    },
  },
  reactions: {
    select: {
      id: true,
      emoji: true,
      userId: true,
      user: { select: { id: true, name: true } },
    },
  },
} as const;

export const registerMessageHandler = (socket: AuthSocket) => {
  const { id: userId } = socket.user;

  //join conversation room
  //join in conversation when client connect

  socket.on("join_conversation", async (conversationId: string) => {
    try {
      //member verify
      const member = await prisma.conversationMember.findUnique({
        where: { userId_conversationId: { userId, conversationId } },
      });
      if (!member) {
        socket.emit("error", { message: "Not a member of this conversation" });
        return;
      }
      //join in socket.io room - this room receive any emit
      socket.join(conversationId);
    } catch (err) {
      console.error("Join conversation error:", err);
    }
  });

  //Leave conversation room
  socket.on("leave_conversation", (conversationId: string) => {
    socket.leave(conversationId);
  });

  // send message
  socket.on("send_message", async (data) => {
    const { conversationId, content, type = "TEXT", replyToId } = data;

    try {
      //Member verify
      const member = await prisma.conversationMember.findUnique({
        where: { userId_conversationId: { userId, conversationId } },
      });
      if (!member) {
        socket.emit("error", { message: "Not a member of this conversation" });
        return;
      }
      //content validate
      if (!content?.trim()) {
        socket.emit("error", { message: "Message cannot be empty" });
        return;
      }
      if (content.length > 2000) {
        socket.emit("error", { message: "Message too long" });
        return;
      }

      // replyToId validate
      if (replyToId) {
        const replyTarget = await prisma.message.findUnique({
          where: { id: replyToId },
        });
        if (
          !replyTarget ||
          replyTarget.conversationId !== conversationId ||
          replyTarget.isDeleted
        ) {
          socket.emit("error", { message: "Invalid reply target" });
          return;
        }
      }
      //save to db
      const message = await prisma.message.create({
        data: {
          content: content.trim(),
          type,
          senderId: userId,
          conversationId,
          ...(replyToId && { replyToId }),
        },
        select: messageSelect,
      });
      //conversation updatedAt updatre => for sidebar sort
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });

      //emit to all member in room - with sender
      socket.to(conversationId).emit("new_message", message);
      //sender emit with yourself
      socket.emit("new_message", message);
    } catch (err) {
      console.error("Send message error", err);
      socket.emit("error", { message: "Failed to send message" });
    }
  });

  // mark - seen
  socket.on("mark_seen", async ({ conversationId, messageId }) => {
    try {
      const member = await prisma.conversationMember.findUnique({
        where: { userId_conversationId: { userId, conversationId } },
        include: { user: { select: { id: true, name: true } } },
      });

      if (!member) return;

      // lastReadAt update
      await prisma.conversationMember.update({
        where: { userId_conversationId: { userId, conversationId } },
        data: { lastReadAt: new Date() },
      });

      // knowing all conversation member => for showing seen indicator
      socket.to(conversationId).emit("message_seen", {
        conversationId,
        messageId,
        seenBy: {
          userId: member.user.id,
          userName: member.user.name,
        },
      });
    } catch (err) {
      console.error("Mark seen error:", err);
    }
  });
};
