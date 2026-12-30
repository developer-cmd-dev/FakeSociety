import WebSocket from "ws"
import axios from "axios";

import readLine from 'node:readline/promises';
import { access, readFile, writeFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const HTTP_AUTH_URL = 'http://localhost:3000/spawner-auth';

let ws: WebSocket | null = null;

export { ws };

export function getAuthDir(): string {
    return path.join(homedir(), '.theAutomationAuth');
}

export function getTokenFile(): string {
    return path.join(getAuthDir(), 'token.txt');
}

function main() {
    userAuthenticaton()
        .then(() => {
            console.log('Authentication complete. Connecting to WebSocket...');
            connectWebSocket();
        })
        .catch((error) => {
            console.log('Authentication failed:', error instanceof Error ? error.message : error);
            process.exit(0);
        });
}

/**
 * Authentication:
 * Checks if an auth code exists locally (~/.theAutomationAuth/token.txt).
 * Verifies it against the HTTP server (http://localhost:3000/spawner-auth).
 * If not found or invalid, prompts the user to sign in and provide an auth code.
 */
export async function userAuthenticaton(): Promise<void> {
    try {
        const authDir = await checkAuthDirectoryExist();
        const token = await readAuthToken(authDir);
        console.log('Auth code found. Verifying via HTTP server...');
        const isValid = await verifyAuthCodeViaHttp(token);
        if (isValid) {
            console.log('User authenticated and authorized successfully.');
            return;
        }
        console.log('Stored auth code is no longer valid.');
        await deleteAuthToken();
        await promptForAuthToken();
    } catch (error) {
        if (error instanceof Error) {
            console.log('User is not authenticated, Please do sign in and add Auth token here.');
            await promptForAuthToken();
        }
    }
}

/**
 * Authorization:
 * Verifies the auth code against the HTTP server instead of the WebSocket.
 */
export async function verifyAuthCodeViaHttp(token: string): Promise<boolean> {
    try {
        const response = await axios.get(HTTP_AUTH_URL, {
            data: { token },
            headers: { 'Content-Type': 'application/json' },
        });
        return response.status === 200;
    } catch (error: any) {
        if (error.response) {
            console.log('HTTP auth verification failed:', error.response.status, error.response.data?.message || '');
        } else {
            console.log('HTTP auth verification error:', error.message);
        }
        return false;
    }
}

/**
 * Prompts the user to sign in by providing an auth code,
 * verifies it via HTTP, saves it locally if valid.
 */
export async function promptForAuthToken(): Promise<void> {
    const token = await terminalInput('Please enter your auth code (test code: 7c9e6679-7425-40de-944b-e07fc1f90ae7): ');

    if (!token) {
        console.log('No auth code provided. Exiting...');
        process.exit(0);
        return;
    }

    const isValid = await verifyAuthCodeViaHttp(token);
    if (!isValid) {
        console.log('Invalid auth code. Exiting...');
        await deleteAuthToken();
        process.exit(0);
        return;
    }

    await saveAuthToken(token);
    console.log('Auth code verified and saved successfully.');
}

export function connectWebSocket() {
    ws = new WebSocket('ws://localhost:8080');

    ws.on('open', () => {
        console.log('Server connected');
        console.log('Spawner is ready to run.');
    })

    ws.on('message', (data) => {
        try {
            const message = JSON.parse(typeof data === 'string' ? data : data.toString());
            console.log('Received message from server:', message);
        } catch (error) {
            console.log('Received message from server:', typeof data === 'string' ? data : data.toString());
        }
    })

    ws.on('close', () => {
        console.log('Server disconnected.');
        process.exit(0);
    })

    ws.on('error', (error) => {
        console.log(error);
        process.exit(0);
    })
}

export async function readAuthToken(authDir: string): Promise<string> {
    const token = await readFile(path.join(authDir, 'token.txt'), 'utf-8');
    const trimmed = token.trim();

    if (!trimmed) {
        throw new Error('Auth token is empty');
    }

    return trimmed;
}

export async function saveAuthToken(token: string): Promise<void> {
    await mkdir(getAuthDir(), { recursive: true });
    await writeFile(getTokenFile(), token, 'utf-8');
    console.log('Auth token saved successfully.');
}

export async function deleteAuthToken(): Promise<void> {
    try {
        await access(getTokenFile());
        await writeFile(getTokenFile(), '', 'utf-8');
        console.log('Invalid auth code removed from local storage.');
    } catch {
        // Token file does not exist, nothing to delete
    }
}

export async function checkAuthDirectoryExist(): Promise<string> {
    try {
        const homeDir = homedir();
        const findDir = path.join(homeDir, '.theAutomationAuth');
        await access(findDir);
        return findDir;

    } catch (error) {
        throw new Error('Auth Directory not exist');
    }
}

export async function terminalInput(message?: string): Promise<string> {

    const rl = readLine.createInterface({
        input: process.stdin,
        output: process.stdout
    })


    const result = await rl.question(message || "");
    rl.close();
    return result.trim();

}

if (import.meta.main) main();
