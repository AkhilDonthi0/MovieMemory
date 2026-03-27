import { GET } from "@/app/api/fact/route";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";

jest.mock("@/lib/auth");
jest.mock("@/lib/prisma", () => ({
  prisma: {
    movie: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn(),
    },
    fact: {
      findFirst: jest.fn(),
      create: jest.fn(),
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

describe("Fact API - Caching (Variant A)", () => {
  const MOCK_USER_ID = "user-123";
  const MOCK_MOVIE_ID = "movie-123";
  const MOCK_MOVIE_NAME = "Inception";

  beforeEach(() => {
    jest.clearAllMocks();
    
    (auth as jest.Mock).mockResolvedValue({
      user: { id: MOCK_USER_ID },
    });

    (prisma.movie.findUnique as jest.Mock).mockResolvedValue({
      name: MOCK_MOVIE_NAME,
      userId: MOCK_USER_ID,
    });
  });

  it("should return cached fact if it is less than 60 seconds old", async () => {
    const recentFact = {
      text: "Inception fact from cache",
      createdAt: new Date(Date.now() - 30_000), 
    };
    (prisma.fact.findFirst as jest.Mock).mockResolvedValueOnce(recentFact);

    const req = new Request(`http://localhost:3000/api/fact?movieId=${MOCK_MOVIE_ID}`);
    const response = await GET(req);
    const data = await response.json();

    expect(prisma.fact.findFirst).toHaveBeenCalledWith({
      where: { userId: MOCK_USER_ID, movieId: MOCK_MOVIE_ID },
      orderBy: { createdAt: "desc" },
    });
    
    expect(prisma.movie.updateMany).not.toHaveBeenCalled();
    expect(openai.chat.completions.create).not.toHaveBeenCalled();
    
    expect(data.fact).toBe("Inception fact from cache");
    expect(data.cached).toBe(true);
  });

  it("should generate a new fact if the last fact is older than 60 seconds", async () => {
    const oldFact = {
      text: "Old inception fact",
      createdAt: new Date(Date.now() - 90_000), 
    };
    (prisma.fact.findFirst as jest.Mock).mockResolvedValueOnce(oldFact);

    // Lock acquisition
    (prisma.movie.updateMany as jest.Mock).mockResolvedValueOnce({
      count: 1, 
    });

    // OpenAI Success
    (openai.chat.completions.create as jest.Mock).mockResolvedValueOnce({
      choices: [{ message: { content: "New fresh Inception fact!" } }],
    });

    const req = new Request(`http://localhost:3000/api/fact?movieId=${MOCK_MOVIE_ID}`);
    const response = await GET(req);
    const data = await response.json();

    expect(openai.chat.completions.create).toHaveBeenCalled();
    
    expect(prisma.fact.create).toHaveBeenCalledWith({
      data: {
        text: "New fresh Inception fact!",
        movieId: MOCK_MOVIE_ID,
        movieName: MOCK_MOVIE_NAME,
        userId: MOCK_USER_ID,
      }
    });

    expect(data.fact).toBe("New fresh Inception fact!");
    expect(data.cached).toBe(false);
  });

  it("should return 429 if generationlock is held by another request", async () => {
    (prisma.fact.findFirst as jest.Mock).mockResolvedValueOnce(null);

    // Lock fails to acquire
    (prisma.movie.updateMany as jest.Mock).mockResolvedValueOnce({
      count: 0, 
    });

    const req = new Request(`http://localhost:3000/api/fact?movieId=${MOCK_MOVIE_ID}`);
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(429);
    expect(data.error).toBe("Fact generation already in progress. Try again shortly.");
  });
});
