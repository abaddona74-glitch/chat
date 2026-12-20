import { Prisma } from "@prisma/client";
import type { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "./prisma.js";

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .min(2, "Ism kamida 2 ta belgidan iborat bo'lsin")
    .max(40, "Ism 40 ta belgidan oshmasin")
    .optional(),
  username: z
    .string()
    .min(3, "Username kamida 3 ta belgidan iborat bo'lsin")
    .max(30, "Username 30 ta belgidan oshmasin")
    .regex(/^[a-zA-Z0-9_]+$/, "Username faqat harflar, raqamlar va _ bo'lishi mumkin")
    .optional()
    .nullable(),
  avatarUrl: z.string().max(500).optional().nullable()
});

/** Changes one's profile and shows it to everybody. Null: the username belongs to someone else. */
export async function updateProfile(
  io: Server | undefined,
  userId: string,
  data: z.infer<typeof profileUpdateSchema>
) {
  try {
    const updated = await prisma.user.update({ where: { id: userId }, data });
    io?.emit("user:profile-updated", {
      userId,
      displayName: updated.displayName,
      username: updated.username,
      avatarUrl: updated.avatarUrl
    });
    return updated;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
