import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/server/db";
import { authConfig } from "@/auth.config";
import { checkRateLimit, resetRateLimit } from "@/server/rate-limit";

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = String(credentials.email).toLowerCase().trim();
        const password = String(credentials.password);

        const emailLimit = checkRateLimit(`login:email:${email}`, {
          limit: 10,
          windowMs: 15 * 60 * 1000,
        });
        if (!emailLimit.allowed) {
          console.warn(`Rate limit login terpicu untuk akun: ${email}`);
          return null;
        }

        const user = await db.user.findUnique({
          where: { email },
        });

        if (!user || !user.isActive) {
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        resetRateLimit(`login:email:${email}`);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          jabatan: user.jabatan,
          estateName: user.estateName,
          avatarUrl: user.avatarUrl,
        };
      },
    }),
  ],
});
