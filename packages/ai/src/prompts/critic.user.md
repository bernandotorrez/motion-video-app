Evaluate scene "{{sceneId}}" (theme "{{theme.name}}") from its three rendered keyframes (25%, 60%, 95%) below.

SCENE JSON:
```json
{{sceneOutline}}
```

Inspect every attached frame carefully and return `CriticOutput` JSON (`scores`, `reasons`, `verdict`, `issues`, `patch`). All patch paths MUST target `/scenes/@{{sceneId}}/...`.
