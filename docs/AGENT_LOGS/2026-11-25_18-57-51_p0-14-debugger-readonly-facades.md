Title: P0-14 read-only debugger facades

Summary:
Replaced the mutable `debugger` and `debuggerUI` getters on AppController with read-only facades exposing only safe query methods. Added a class-level comment that `_`-prefixed properties are private, and noted `aiBuilder`/`ioAnalyzer`/`cache` getters are feature instances with controlled APIs.
