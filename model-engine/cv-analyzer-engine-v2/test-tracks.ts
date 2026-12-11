
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync('tracks_data.json', 'utf-8'));
console.log('Total tracks:', data.length);
console.log('First track name:', data[0].track_name);
console.log('First track beginner resource 0:', data[0].roadmaps.beginner[0].resources[0]);

