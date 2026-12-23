# Judging a title's moods

Read `data/mood-sweep/todo.tsv` and add a line per title to the file its first column names, in `judged/`: the provider id, a tab, the moods, comma separated, in the order below.

The question is what somebody wants tonight, not what the title contains. A mood counts when most people who picked the title for that wish would be happy with it.

| id | shown as | it fits |
|---|---|---|
| `calm` | Slow me down | quiet, cosy, gentle: My Neighbor Totoro, Stardew Valley, Planet Earth |
| `cheer` | Cheer me up | funny or feel good |
| `heart` | Touch my heart | moving, sad, romantic |
| `brain` | Feed my brain | you learn or work something out: documentaries, real science, puzzles, strategy. Not a story that is merely clever |
| `twist` | Mess with my head | twists, unreliable worlds, unsettling ideas |
| `away` | Take me away | a big world, big stakes, a long journey |
| `suspense` | Keep me in suspense | you need to know what happens next |
| `scare` | Scare me | horror and dread |
| `excite` | Excite me | speed, action, spectacle |

- One to three moods, the strongest ones. Three only where each of them would be a good reason alone.
- **Unsure means no line at all.** Judge from what you know of the title, and from its tags only where they are plain (horror, sitcom). A missing title is asked again next week, a wrong one is recommended to somebody.
- `-` is for a title you do know and that suits none.
- Darkness is not a mood: a dark film is `scare`, `suspense`, `twist` or `heart`, or none of them.
