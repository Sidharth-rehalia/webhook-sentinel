import { IncidentStatus } from "@prisma/client";
import { prisma } from "../lib/prisma";

export const INCIDENT_FAILURE_THRESHOLD = 2;

export type IncidentAction = "OPEN" | "RESOLVE" | "NONE";

export function evaluateIncidentAction(params: {
  success: boolean;
  consecutiveFailures: number;
  hasOpenIncident: boolean;
}): IncidentAction {
  const { success, consecutiveFailures, hasOpenIncident } = params;

  if (!success && consecutiveFailures >= INCIDENT_FAILURE_THRESHOLD && !hasOpenIncident) {
    return "OPEN";
  }

  if (success && hasOpenIncident) {
    return "RESOLVE";
  }

  return "NONE";
}

export async function syncEndpointIncident(params: {
  endpointId: string;
  endpointName: string;
  success: boolean;
  consecutiveFailures: number;
  errorMessage: string | null;
  now?: Date;
}): Promise<IncidentAction> {
  const now = params.now ?? new Date();

  const openIncident = await prisma.incident.findFirst({
    where: {
      endpointId: params.endpointId,
      status: IncidentStatus.OPEN,
    },
    select: { id: true },
  });

  const action = evaluateIncidentAction({
    success: params.success,
    consecutiveFailures: params.consecutiveFailures,
    hasOpenIncident: openIncident !== null,
  });

  if (action === "OPEN") {
    const reason = params.errorMessage
      ? `${params.errorMessage} (${params.consecutiveFailures} consecutive failures)`
      : `Endpoint failed ${params.consecutiveFailures} consecutive checks`;

    await prisma.incident.create({
      data: {
        endpointId: params.endpointId,
        status: IncidentStatus.OPEN,
        reason,
        startedAt: now,
      },
    });

    console.warn(`[incident] OPENED for "${params.endpointName}": ${reason}`);
  } else if (action === "RESOLVE") {
    await prisma.incident.updateMany({
      where: {
        endpointId: params.endpointId,
        status: IncidentStatus.OPEN,
      },
      data: {
        status: IncidentStatus.RESOLVED,
        resolvedAt: now,
      },
    });

    console.log(`[incident] RESOLVED for "${params.endpointName}"`);
  }

  return action;
}
