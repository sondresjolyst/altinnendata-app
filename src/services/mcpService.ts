import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';

/** One app that has been given access to the content, as the admin list shows it. */
export interface McpConnection {
    id: string;
    clientName: string;
    clientHost: string;
    createdAt: string;
    lastUsedAt: string | null;
}

/** The address of the MCP endpoint: the origin of the API address plus `/mcp`. */
export function mcpUrl(apiUrl: string): string {
    return `${new URL(apiUrl).origin}/mcp`;
}

/** The admin calls. */
const McpService = {
    listConnections: () =>
        request(() => axiosInstance.get<McpConnection[]>('/mcp/connections'), 'Failed to load AI connections'),

    /** Removes the access of one app. Throws when the API refuses. */
    revoke: async (id: string) => {
        await request(() => axiosInstance.delete(`/mcp/connections/${encodeURIComponent(id)}`), 'Failed to remove AI connection');
    },
};

export default McpService;
