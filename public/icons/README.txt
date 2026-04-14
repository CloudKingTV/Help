Drop the following PNGs in this folder before deploying:

  icon-192.png           192x192   (any purpose)
  icon-512.png           512x512   (any purpose)
  icon-maskable-512.png  512x512   (maskable; safe zone inside central 80%)

Any image editor or a tool like https://maskable.app/ will generate these.
The PWA manifest references these files; without them the install prompt
will not appear on Android Chrome.
