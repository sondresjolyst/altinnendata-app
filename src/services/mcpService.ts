import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';

/** One app that has been given access to the content, as the admin list shows it. */
export interface McpConnection {
    id: string;
    clientName: string | null;
    clientHost: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    /** What the app may do, such as `content:read` and `content:write`. Missing from older API versions. */
    scopes?: string[];
}

/** The address and name the server gives for the MCP endpoint. */
export interface McpServerInfo {
    resourceUrl: string;
    name: string;
}

/** The admin calls. */
const McpService = {
    listConnections: () =>
        request(() => axiosInstance.get<McpConnection[]>('/mcp/connections'), 'Failed to load AI connections'),

    getServer: () =>
        request(() => axiosInstance.get<McpServerInfo>('/mcp/connections/server'), 'Failed to load the AI address'),

    /** Removes the access of one app. Gives `gone` when it was already removed. Throws when the API refuses. */
    revoke: async (id: string): Promise<'removed' | 'gone'> => {
        const response = await request(
            () => axiosInstance
                .delete(`/mcp/connections/${encodeURIComponent(id)}`, { validateStatus: status => status < 400 || status === 404 })
                .then(result => ({ data: result })),
            'Failed to remove AI connection',
        );
        return response.status === 404 ? 'gone' : 'removed';
    },
};

export default McpService;
