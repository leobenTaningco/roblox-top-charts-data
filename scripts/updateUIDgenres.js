import "dotenv/config";
import fs from "node:fs/promises"
import { json2csv } from 'json-2-csv';

async function getGenre(uid){
  const resSubGenre = await fetch(
    `https://games.roblox.com/v1/games?universeIds=${uid}`,
    {
      method: "GET",
      headers: {
        "x-api-key": process.env.ROBLOX_API_KEY,
      },
    },
  );
  
  const rawDataJSON = await resSubGenre.json();
  const rawData = rawDataJSON.data;

  const data = rawData.map(game=>({
    id: game.id || uid,
    genre_l1: game.genre_l1,
    genre_l2: game.genre_l2
  }))

  return data;
}

// divide the file by x each group
function chunkArray(arr,size){
  if(size<=0) return [];

  const chunks = [];
  for(let i=0; i<arr.length; i+=size){
    chunks.push(arr.slice(i,i+size));
  };

  return chunks;
}

//to read each line of universe-ids.csv
export async function updateGenres(uids){
  const genresFilePath = './data/genres.csv'
  await fs.appendFile(genresFilePath, '\n', 'utf8');

  const batches = chunkArray(uids, 50); // 50 UIDs per req is the limit
  for(const batch of batches){
    const uidToGet = batch.join(',');
    const response = await getGenre(uidToGet);
    
    const csvContents = json2csv(response,{
        prependHeader: false
    });
    await fs.appendFile(genresFilePath, csvContents); 
  }
  await fs.appendFile(genresFilePath, '\n', 'utf8');
  console.log('\nDone!');
}