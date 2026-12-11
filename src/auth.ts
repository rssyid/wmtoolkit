import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/server/db";
import { authConfig } from "@/auth.config";
import { checkRateLimit, extractClientIp, resetRateLimit } from "@/server/rate-limit";

// Hash bcrypt 10 putaran valid (bukan sandi nyata) untuk menyamakan waktu komputasi saat akun tidak ditemukan/nonaktif.
const DUMMY_PASSWORD_HASH =
  "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = String(credentials.email).toLowerCase().trim();
        const password = String(credentials.password);
        const ip = request ? extractClientIp(request) : "unknown";
        const emailIpKey = `login:email-ip:${email}:${ip}`;
        const emailKey = `login:email:${email}`;

        const [emailIpLimit, emailLimit] = await Promise.all([
          checkRateLimit(emailIpKey, {
            limit: 10,
            windowMs: 15 * 60 * 1000,
          }),
          checkRateLimit(emailKey, {
            limit: 20,
            windowMs: 15 * 60 * 1000,
          }),
        ]);

        if (!emailIpLimit.allowed || !emailLimit.allowed) {
          console.warn(`Rate limit login terpicu untuk akun ${email} dari IP ${ip}`);
          return null;
        }

        const user = await db.user.findUnique({
          where: { email },
        });

        if (!user || !user.isActive) {
          await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        await Promise.all([resetRateLimit(emailIpKey), resetRateLimit(emailKey)]);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          jabatan: user.jabatan,
          estateName: user.estateName,
          avatarUrl: user.avatarUrl,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
});
