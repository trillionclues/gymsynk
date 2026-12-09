package com.gymsynk.common.util

/**
 * Derives a short 2-3 character uppercase prefix from an organization name
 * for member numbers (e.g. IF-00001) and receipt IDs (e.g. IF-REC-A4CCC44C).
 */
fun orgPrefix(orgName: String): String {
    val words = orgName
        .trim()
        .split(Regex("[^A-Za-z0-9]+"))
        .filter { it.isNotBlank() }

    val raw = when {
        words.size >= 2 -> words.take(3).map { it.first().uppercaseChar() }.joinToString("")
        words.size == 1 -> words[0].take(3).uppercase()
        else -> "MB"
    }
    return raw.ifBlank { "MB" }
}
