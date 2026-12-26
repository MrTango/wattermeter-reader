# Water meter reader

A web app for Android phones. It reads mechanical water meters with the camera,
calculates the consumption and prepares a WhatsApp message. Everything runs on the
phone, also without a connection. There is no server, and the page is not allowed to
contact any (see the Content-Security-Policy in `app/index.html`). German, English and
Romanian, and the message can be in another language than the app.

## Install

Put the folder `app` on any web space with HTTPS, which the camera needs. With GitHub
Pages, `.github/workflows/pages.yml` does it on every push. Then open the address in
Chrome on the phone and choose "Install app" or "Add to home screen" in the menu.

## How it works

- **Reading:** a small neural network (1.2 MB) trained on real meter wheels finds the
  row of numbers and reads it. For a new meter it tries 9 to 4 digits, takes the longest
  row that is certain, and finds the comma by the red digits or the red frame.
  Uncertain digits are highlighted, and every reading is confirmed before it is saved.
- **Consumption in the message:** the difference to the reading closest to one month
  before the latest one. Another one can be chosen.
- **Consumption per calendar month:** what was used between two readings, spread evenly
  over the days.
- **WhatsApp:** opens WhatsApp with the text. Nothing is sent until you press send there.
- **Not supported:** the small round dials with pointers, and meters with an LCD.

## Design

[Material Web](https://github.com/material-components/material-web), Google's web components
for Material 3, the design system of Android. `app/vendor` holds the parts that are used, so
that they work offline. `tools/material` builds them, which needs `npm install` there and Bun.

## Development

Nothing to install and no build step for the app itself.

    npm start                 # http://localhost:8080, the camera works on localhost
    npm test                  # needs ffmpeg
    node test/browser.cjs     # the whole app in Chromium, needs a global Playwright
    npm run stamp             # after every change in app/, updates the offline copy
    sh tools/build.sh         # after a change in tools/net.c, needs clang and wasm-ld

`app/ocr/model.bin` comes from `tools/export_model.py`.

## Credits

The digit network is [meter-digits-recognizer](https://github.com/ardiloot/meter-digits-recognizer).
The search for the row of numbers and the photos in `test/photos` come from
[ha-automatic-meter-reader](https://github.com/ardiloot/ha-automatic-meter-reader). Both are by
Ardi Loot under the MIT licence, see `app/licences.txt`.
