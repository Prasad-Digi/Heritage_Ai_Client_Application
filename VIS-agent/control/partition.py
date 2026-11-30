from typing import List, Dict

def shard_cameras(cameras: List[Dict], max_per_shard: int) -> List[List[Dict]]:
    shard = []
    shards = []
    for cam in cameras:
        print (cam)
        shard.append(cam)
        if len(shard) >= max_per_shard:
            shards.append(shard); shard = []
    if shard: shards.append(shard)
    return shards
