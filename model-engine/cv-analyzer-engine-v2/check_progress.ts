import { Client } from 'pg';
async function run() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const res = await client.query('SELECT count(*) FROM skill_nodes');
  console.log('Skill nodes count:', res.rows[0].count);
  await client.end();
}
run().catch(console.error);
