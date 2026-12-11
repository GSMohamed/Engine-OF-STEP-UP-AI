import json
with open('tracks_data.json', 'r', encoding='utf-8') as f:
  for i, t in enumerate(json.load(f)): print(f'{i}: {t[\"track_name\"]}')
