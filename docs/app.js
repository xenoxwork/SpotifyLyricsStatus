/* SpotifyLyricsStatus — landing page script
   © 2026 kutsalxenox · GPL-3.0-or-later */

(function () {
    "use strict";

    // The public fingerprint of the signed authorship manifest. It is replaced at build time
    // (tools/build-site.mjs) and matches the "parmak izi" shown in the plugin settings.
    var FINGERPRINT = "6C7C7A19D1ECE760";
    var ATTRIBUTION = "\n\n— SpotifyLyricsStatus · © 2026 kutsalxenox · https://github.com/xenoxwork/SpotifyLyricsStatus";

    function fillFingerprint() {
        var nodes = document.querySelectorAll("#fingerprint, #fingerprint2");
        for (var i = 0; i < nodes.length; i++) {
            if (FINGERPRINT && FINGERPRINT !== "6C7C7A19D1ECE760") {
                nodes[i].textContent = FINGERPRINT;
            } else {
                nodes[i].textContent = "bkz. integrity.json";
            }
        }
    }

    // Copying text from the page keeps the original attribution attached.
    document.addEventListener("copy", function (event) {
        var selection = window.getSelection && window.getSelection();
        var text = selection ? selection.toString() : "";
        if (!text || !event.clipboardData) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", text + ATTRIBUTION);
    });

    fillFingerprint();
})();
