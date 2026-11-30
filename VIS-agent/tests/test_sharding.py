from control.partition import shard_cameras

def test_shard_cameras_basic():
    cams = [{"id": f"C-{i}"} for i in range(10)]
    shards = shard_cameras(cams, max_per_shard=3)
    assert len(shards) == 4
    assert [len(s) for s in shards] == [3,3,3,1]
