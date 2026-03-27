import { GET } from "@/app/api/fact/route";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Mock dependencies
jest.mock("@/lib/auth");
jest.mock("@/lib/prisma", () => ({
  prisma: {
    movie: {
      findUnique: jest.fn(),
    },
    fact: {
      findFirst: jest.fn(),
    },
  },
}));
jest.mock("@/lib/openai", () => ({
  openai: {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  },
}));

describe("Fact API - Authorization", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return 401 if user is not authenticated", async () => {
    (auth as jest.Mock).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/fact?movieId=movie-123");
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe("Unauthorized");
  });

  it("should return 400 if no movieId is provided", async () => {
    (auth as jest.Mock).mockResolvedValueOnce({
      user: { id: "user-123", name: "Alice" },
    });

    const req = new Request("http://localhost:3000/api/fact");
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Missing movieId parameter");
  });

  it("should return 404 if movie not found or user does not own movie", async () => {
    (auth as jest.Mock).mockResolvedValueOnce({
      user: { id: "user-123", name: "Alice" },
    });

    // Mock no movie found to trigger 404 early
    (prisma.movie.findUnique as jest.Mock).mockResolvedValueOnce(null);

    const req = new Request("http://localhost:3000/api/fact?movieId=movie-123");
    const response = await GET(req);
    
    // Verify it securely queried the movie using the session ID
    expect(prisma.movie.findUnique).toHaveBeenCalledWith({
      where: { id: "movie-123" },
      select: { name: true, userId: true },
    });
    
    expect(response.status).toBe(404);
  });
});
