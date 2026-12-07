import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        tenantSlug: { label: "Empresa" },
        email: { label: "E-mail" },
        password: { label: "Senha", type: "password" },
      },
      authorize: async (credentials) => {
        const res = await fetch(`${BACKEND_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenant_slug: credentials?.tenantSlug,
            email: credentials?.email,
            password: credentials?.password,
          }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        return {
          id: `${credentials?.tenantSlug}:${credentials?.email}`,
          name: data.name,
          accessToken: data.access_token as string,
          role: data.role as string,
          tenantName: data.tenant_name as string,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.accessToken = (user as { accessToken: string }).accessToken;
        token.role = (user as { role: string }).role;
        token.tenantName = (user as { tenantName: string }).tenantName;
      }
      return token;
    },
    async session({ session, token }) {
      return {
        ...session,
        accessToken: token.accessToken as string,
        role: token.role as string,
        tenantName: token.tenantName as string,
      };
    },
  },
  pages: {
    signIn: "/login",
  },
});
