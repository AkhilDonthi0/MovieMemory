// Global mock for next-auth to avoid ESM syntax errors in Jest
jest.mock("next-auth", () => {
  return Object.assign(jest.fn(() => ({
    handlers: { GET: jest.fn(), POST: jest.fn() },
    auth: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
  })), {
    __esModule: true,
    default: jest.fn(() => ({
      handlers: { GET: jest.fn(), POST: jest.fn() },
      auth: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
    })),
  });
});

jest.mock("next-auth/providers/google", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn((body, init) => {
      return {
        status: init?.status ?? 200,
        json: async () => body,
      };
    }),
  },
}));
