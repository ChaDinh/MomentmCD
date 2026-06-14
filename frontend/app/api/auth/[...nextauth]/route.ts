import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import GitHubProvider from "next-auth/providers/github";

const handler = NextAuth({
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      try {
        const res = await fetch(`${process.env.INTERNAL_API_URL || "http://backend:8000"}/api/social-auth/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: account?.provider,
            email: user.email,
            name: user.name,
            image: user.image,
          }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        (user as any).djangoTokens = data.tokens;
        (user as any).djangoUser = data.user;
        return true;
      } catch {
        return false;
      }
    },
    async jwt({ token, user }) {
      if (user) {
        token.djangoTokens = (user as any).djangoTokens;
        token.djangoUser = (user as any).djangoUser;
      }
      return token;
    },
    async session({ session, token }) {
      (session as any).djangoTokens = token.djangoTokens;
      (session as any).djangoUser = token.djangoUser;
      return session;
    },
  },
  pages: {
    signIn: "/",
  },
});

export { handler as GET, handler as POST };
