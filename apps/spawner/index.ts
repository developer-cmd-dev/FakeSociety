import WebSocket from "ws"

import readLine from 'node:readline/promises';
import { access, stat } from "node:fs/promises";
import * as os from 'node:os'
import { homedir } from "node:os";
import path from "node:path";
import axios from "axios";

function main() {
    const ws = new WebSocket('ws://localhost:8080');

    ws.on('open', async () => {
        console.log('Server connected');
        console.log('Authenticating User...');
        userAuthenticaton()
    })

    ws.on('message', (event) => {

    })


    ws.on('close', (close) => {
        console.log('Server disconnected.');
        process.exit(0);
    })

    ws.on('error', (error) => {
        console.log(error);
        process.exit(0);
    })
}

async function userAuthenticaton() {
    try {
        const getDir = await checkAuthDirectoryExist();
        const getToken= 45;
    } catch (error) {
        if (error instanceof Error) {
            console.log('User is not authenticated, Please do sign in and add Auth token here. ');
        


        }
    }
}


export async function checkAuthDirectoryExist(): Promise<string> {
    try {
        const homeDir = os.homedir();
        const findDir = path.join(homeDir, '.theAutomationAuth');
        await access(findDir);
        return findDir;

    } catch (error) {
        throw new Error('Auth Directory not exsist');
    }
}


async function terminalInput(message?: string): Promise<string> {

    const rl = readLine.createInterface({
        input: process.stdin,
        output: process.stdout
    })


    const result = await rl.question(message || "");
    rl.close();
    return result.trim();

}



main()