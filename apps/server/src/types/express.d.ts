declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        /** Null for a token signed before sessions existed. */
        sessionId: string | null;
      };
    }
  }
}

export {};
