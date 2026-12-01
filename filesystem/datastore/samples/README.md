# Datastore samples (source repo only)

Live content under `filesystem/datastore/` is **appliance-local**. It is included in **`knack backup`** / restore from your private `knack-appliance` repo, not in the public Knack source tree.

Copy templates from this directory into your appliance tree as needed, for example:

```bash
mkdir -p filesystem/datastore/cursor-skills
cp -R filesystem/datastore/samples/cursor-skills/example-skill \
  filesystem/datastore/cursor-skills/
```

Same pattern for other datastore subtrees (`moodle/`, `botium-box/`, etc.) on your machine.