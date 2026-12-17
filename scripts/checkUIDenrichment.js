import fs from 'node:fs/promises';
import "dotenv/config" 
import { updatePlatforms } from './updateUIDplatforms.js'
import { updateGenres } from './updateUIDgenres.js'

const platformsFilePath = `./data/platforms.csv`;
const genresFilePath = `./data/genres.csv`;
const uidFilePath = './data/universe-ids.csv';

const dataUID = await fs.readFile(uidFilePath, 'utf8');
const ids = dataUID
    .trim()
    .split('\n')
    .map(idsRow=>idsRow.split(',')[0]);

const dataPlatform = await fs.readFile(platformsFilePath, 'utf8');
const platforms = dataPlatform
    .trim()
    .split('\n')
    .map(platformsRow=>platformsRow.split(',')[0]);

const dataGenre = await fs.readFile(genresFilePath, 'utf8');
const genres = dataGenre
    .trim()
    .split('\n')
    .map(genresRow=>genresRow.split(',')[0]);
    
// const idsSet = new Set(ids);
const platformsSet = new Set(platforms);
const genresSet = new Set(genres);

const toCheck = [genres, platforms];

const missingGenres = ids.filter(uid=>!genresSet.has(uid));
const missingPlatforms = ids.filter(uid=>!platformsSet.has(uid));

if(missingGenres.length!=0){
    console.log(`Missing Genres: ${missingGenres}`);
    await updateGenres(missingGenres);
    console.log("Done!")
} else console.log("No missing genres");

if(missingPlatforms.length!=0){
    console.log(`Missing Platforms: ${missingPlatforms}`);
    await updatePlatforms(missingPlatforms);
    console.log("Done!")
} else console.log("No missing platforms");


