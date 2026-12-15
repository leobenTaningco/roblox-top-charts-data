import { readFile } from 'node:fs/promises';

async function readJSONBFile() {
    try {
        const data = await readFile('data/top-earning/roblox-data-2026-12-13T18-09-41-422Z.json',
            'utf8');
        const jsonData = JSON.parse(data);
        console.log(jsonData)

    } catch (error) {
        console.error('Error reading JSON: ', error);
    }
}

readJSONBFile();