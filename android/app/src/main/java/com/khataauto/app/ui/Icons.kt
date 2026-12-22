package com.khataauto.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** Thin line icons on a 24x24 grid. */
const val HOME = "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5"
const val BOOK = "M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6"
const val ZAP = "M13 2L4 14h7l-1 8 9-12h-7z"
const val CLOUD = "M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1-.5 7.5z"
const val SEARCH = "M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0M16 16l5 5"
const val CLOSE = "M6 6l12 12M18 6L6 18"
const val SUN = "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.500L19 19M5 19l1.5-1.5M17.500 6.500L19 5"
const val MOON = "M20 14.5A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"
const val REFRESH = "M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500l2-2.500M20 20v-5h-5"
const val SCAN = "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16"
const val PASTE = "M9 4h6v3H9zM15 5h3v16H6V5h3M9 12h6M9 16h4"
const val BELL = "M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"
const val SHARE = "M12 15V3M8 7l4-4 4 4M5 12v9h14v-9"
const val DOWNLOAD = "M12 3v12M8 11l4 4 4-4M5 20h14"
const val SMS = "M4 4h16v12H9l-5 4zM8 9h8M8 12h5"
const val WALLET = "M3 7h16v13H3zM3 7l13-4v4M15 13.500h4"
const val CARD = "M3 6h18v12H3zM3 10h18M7 15h4"
const val BANK = "M3 9l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"
const val COINS = "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500"
const val TREND_UP = "M3 17l6-6 4 4 8-8M15 7h6v6"
const val TREND_DOWN = "M3 7l6 6 4-4 8 8M15 17h6v-6"
const val CART = "M3 4h2l2.500 11h10l2.500-8H6M9 20a1 1 0 1 0 .1 0M17 20a1 1 0 1 0 .1 0"
const val CAR = "M5 16v3M19 16v3M3 16v-4l2.500-6h13L21 12v4zM3 12h18M7 14h.1M17 14h.1"
const val FOOD = "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3"
const val TRASH = "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"

private val cache = HashMap<String, ImageVector>()

fun icon(d: String): ImageVector = cache.getOrPut(d) {
    ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        .addPath(
            pathData = PathParser().parsePathString(d).toNodes(),
            stroke = SolidColor(Color.Black), strokeLineWidth = 1.6f,
            strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round
        ).build()
}
