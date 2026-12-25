import { EndpointStatus, HttpMethod, Prisma } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const httpUrlSchema = z
  .string()
  .url("Must be a valid URL")
  .refine((val) => val.startsWith("http://") || val.startsWith("https://"), {
    message: "URL must use http:// or https://",
  });

const createEndpointSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  url: httpUrlSchema,
  method: z.nativeEnum(HttpMethod).default(HttpMethod.GET),
  headers: z.record(z.string()).nullable().optional(),
  expectedStatus: z.number().int().min(100).max(599).default(200),
  intervalSeconds: z.number().int().min(15).max(3600).default(60),
  timeoutMs: z.number().int().min(1000).max(30000).default(8000),
  isActive: z.boolean().default(true),
});

const updateEndpointSchema = createEndpointSchema.partial();

function isPrismaNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}

function formatZodError(error: z.ZodError) {
  return {
    error: "Validation failed",
    details: error.flatten().fieldErrors,
  };
}

export const endpointsRouter = Router();

endpointsRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const endpoints = await prisma.endpoint.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        checks: {
          take: 1,
          orderBy: { checkedAt: "desc" },
        },
        _count: {
          select: {
            incidents: { where: { status: "OPEN" } },
          },
        },
      },
    });

    res.json({ data: endpoints });
  } catch (err) {
    next(err);
  }
});

endpointsRouter.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const endpoint = await prisma.endpoint.findUnique({
      where: { id: req.params.id },
      include: {
        checks: {
          take: 20,
          orderBy: { checkedAt: "desc" },
        },
        incidents: {
          take: 10,
          orderBy: { startedAt: "desc" },
        },
      },
    });

    if (!endpoint) {
      res.status(404).json({ error: "Endpoint not found" });
      return;
    }

    res.json({ data: endpoint });
  } catch (err) {
    next(err);
  }
});

endpointsRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = createEndpointSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  try {
    const { isActive, headers, ...rest } = parsed.data;
    const endpoint = await prisma.endpoint.create({
      data: {
        ...rest,
        headers: headers === undefined ? undefined : headers === null ? Prisma.JsonNull : headers,
        isActive,
        status: isActive ? EndpointStatus.UNKNOWN : EndpointStatus.PAUSED,
      },
    });

    res.status(201).json({ data: endpoint });
  } catch (err) {
    next(err);
  }
});

endpointsRouter.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = updateEndpointSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  try {
    const existing = await prisma.endpoint.findUnique({
      where: { id: req.params.id },
    });

    if (!existing) {
      res.status(404).json({ error: "Endpoint not found" });
      return;
    }

    const { headers, isActive, ...rest } = parsed.data;
    let status = existing.status;

    if (isActive === false) {
      status = EndpointStatus.PAUSED;
    } else if (isActive === true && existing.status === EndpointStatus.PAUSED) {
      status = EndpointStatus.UNKNOWN;
    }

    const updated = await prisma.endpoint.update({
      where: { id: req.params.id },
      data: {
        ...rest,
        ...(headers !== undefined
          ? { headers: headers === null ? Prisma.JsonNull : headers }
          : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        status,
      },
    });

    res.json({ data: updated });
  } catch (err) {
    if (isPrismaNotFound(err)) {
      res.status(404).json({ error: "Endpoint not found" });
      return;
    }
    next(err);
  }
});

endpointsRouter.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.endpoint.delete({
      where: { id: req.params.id },
    });
    res.status(204).send();
  } catch (err) {
    if (isPrismaNotFound(err)) {
      res.status(404).json({ error: "Endpoint not found" });
      return;
    }
    next(err);
  }
});
