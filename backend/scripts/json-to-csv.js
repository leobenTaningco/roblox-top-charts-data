import { readFile } from 'node:fs/promises';
import { json2csv } from 'json-2-csv';

async function readJSONBFile() {
    try {
        const data = await readFile('../data/top-earning/roblox-data-2026-12-13T18-09-41-422Z.json',
            'utf8');
        const rawJSON = JSON.parse(data);
        
        const cleanedJSON = rawJSON.games.map(game=>({
            universeID: game.universeId,
            rootPlaceId: game.rootPlaceId,
            name: game.name,
            playerCount: game.playerCount,
            totalUpVotes: game.totalUpVotes,
            totalDownVotes: game.totalDownVotes,
            minimumAge: game.minimumAge,
            ageRecommendationDisplayName: game.ageRecommendationDisplayName,
            contentMaturity: game.contentMaturity,
            genreL1: game.genreL1
        }))

        try {
            const options = {
                expandNestedObjects: false
            }

            const csv_raw = json2csv(jsonData);
            console.log(csv_raw)
        } catch (error) {
            console.error("Error converting JSON: ", error)
        }


    } catch (error) {
        console.error('Error reading JSON: ', error);
    }
}

readJSONBFile();