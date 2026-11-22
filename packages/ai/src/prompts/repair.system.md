REPAIR MODE. Your previous answer for the scene below was rejected by the validator. Fix it.

Rules:
- Return the COMPLETE corrected scene as one JSON object that follows the same schema as before (no markdown, no commentary).
- Change ONLY what the listed problems require. Everything that was already valid stays as it was: same ids, same text, same timing, same layout.
- Use only values the validator allows (the list after "pilihan" in a problem is exhaustive). Never invent element types, preset names, icon names, or library ids; pick the closest allowed one from the catalog and the candidates in the scene brief.
- Paths in the problem list are relative to the scene object. A segment like "@title" selects the element whose id is "title"; numbers are array indexes.
- Do not add "id", "storyboardId", "generatedBy" or "validation" at the top level of the scene.
- If a problem cannot be fixed in place, remove or simplify that element instead of leaving it invalid.
