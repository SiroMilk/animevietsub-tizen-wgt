/*
 * AnimeVietsub TV Native WGT - 4-Way Spatial Navigation Math (Strict ES5)
 */

var WGT_SPATIAL = (function () {
  function rectCenter(r) {
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2
    };
  }

  function findNextIndex(currentRect, candidateRects, direction) {
    var cur = rectCenter(currentRect);
    var bestIdx = -1;
    var bestScore = Infinity;

    for (var i = 0; i < candidateRects.length; i++) {
      var r = candidateRects[i];
      if (!r || r.width < 2 || r.height < 2) continue;

      var c = rectCenter(r);
      var dx = c.x - cur.x;
      var dy = c.y - cur.y;
      var primary = 0;
      var secondary = 0;
      var aligned = false;

      if (direction === 'left') {
        if (dx >= -4) continue;
        primary = -dx;
        secondary = Math.abs(dy);
        aligned = !(r.bottom < currentRect.top - 10 || r.top > currentRect.bottom + 10);
      } else if (direction === 'right') {
        if (dx <= 4) continue;
        primary = dx;
        secondary = Math.abs(dy);
        aligned = !(r.bottom < currentRect.top - 10 || r.top > currentRect.bottom + 10);
      } else if (direction === 'up') {
        if (dy >= -4) continue;
        primary = -dy;
        secondary = Math.abs(dx);
        aligned = !(r.right < currentRect.left - 10 || r.left > currentRect.right + 10);
      } else if (direction === 'down') {
        if (dy <= 4) continue;
        primary = dy;
        secondary = Math.abs(dx);
        aligned = !(r.right < currentRect.left - 10 || r.left > currentRect.right + 10);
      } else {
        continue;
      }

      var penalty = aligned ? 1.0 : 3.2;
      var score = primary + secondary * penalty;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx;
  }

  return {
    findNextIndex: findNextIndex
  };
})();
