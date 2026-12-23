package com.khataauto.app.parser

import com.khataauto.app.data.TxnRecord
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToLong

/**
 * Indian Bank / UPI / Credit Card / Debit Card SMS & Notification Auto-Parser.
 * Supports HDFC, ICICI, SBI, Axis, Kotak, PNB, BOB, IDFC, IndusInd, Yes Bank, Amex,
 * PhonePe, Google Pay, Paytm, BHIM, Amazon Pay, Salary & Refunds.
 */
object TransactionParser {

    private val nonTxnPatterns = listOf(
        Regex("\\b(otp|one time password|verification code|cvv|pin is)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(is due on|due date|minimum amount due|bill generated|statement generated|total amount due)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(offer|pre-?approved|loan up to|apply now|cashback up to|flat \\d+%|voucher)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(failed|declined|unsuccessful|rejected|could not be processed)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(will be (auto[- ]?)?(debited|deducted|charged)|scheduled for|reminder|eligible for|on your next)\\b", RegexOption.IGNORE_CASE)
    )

    private val bankPatterns = listOf(
        "HDFC Bank" to Regex("\\bhdfc\\b", RegexOption.IGNORE_CASE),
        "ICICI Bank" to Regex("\\bicici\\b", RegexOption.IGNORE_CASE),
        "SBI" to Regex("\\b(sbi|state bank|yonosbi|sbicard)\\b", RegexOption.IGNORE_CASE),
        "Axis Bank" to Regex("\\baxis\\b", RegexOption.IGNORE_CASE),
        "Kotak Bank" to Regex("\\bkotak\\b", RegexOption.IGNORE_CASE),
        "PNB" to Regex("\\b(pnb|punjab national)\\b", RegexOption.IGNORE_CASE),
        "Bank of Baroda" to Regex("\\b(bob|baroda)\\b", RegexOption.IGNORE_CASE),
        "IDFC First" to Regex("\\bidfc\\b", RegexOption.IGNORE_CASE),
        "IndusInd Bank" to Regex("\\bindusind\\b", RegexOption.IGNORE_CASE),
        "Yes Bank" to Regex("\\byes\\s*bank\\b", RegexOption.IGNORE_CASE),
        "Canara Bank" to Regex("\\bcanara\\b", RegexOption.IGNORE_CASE),
        "Union Bank" to Regex("\\bunion bank\\b", RegexOption.IGNORE_CASE),
        "Federal Bank" to Regex("\\bfederal\\b", RegexOption.IGNORE_CASE),
        "RBL Bank" to Regex("\\brbl\\b", RegexOption.IGNORE_CASE),
        "Bandhan Bank" to Regex("\\bbandhan\\b", RegexOption.IGNORE_CASE),
        "DBS Bank" to Regex("\\bdbs\\b", RegexOption.IGNORE_CASE),
        "HSBC" to Regex("\\bhsbc\\b", RegexOption.IGNORE_CASE),
        "Standard Chartered" to Regex("\\b(standard chartered|stanchart)\\b", RegexOption.IGNORE_CASE),
        "Amex" to Regex("\\b(amex|american express)\\b", RegexOption.IGNORE_CASE),
        "OneCard" to Regex("\\bonecard\\b", RegexOption.IGNORE_CASE),
        "Slice" to Regex("\\bslice\\b", RegexOption.IGNORE_CASE),
        "Fi Money" to Regex("\\b(fi\\s*money|epifi)\\b", RegexOption.IGNORE_CASE),
        "Jupiter" to Regex("\\bjupiter\\b", RegexOption.IGNORE_CASE),
        "Scapia" to Regex("\\bscapia\\b", RegexOption.IGNORE_CASE),
        "Kiwi" to Regex("\\bkiwi\\b", RegexOption.IGNORE_CASE),
        "AU Small Finance" to Regex("\\bau\\s*(bank|small)\\b", RegexOption.IGNORE_CASE),
        "Tata Neu" to Regex("\\btata\\s*neu\\b", RegexOption.IGNORE_CASE),
        "CRED" to Regex("\\bcred\\b", RegexOption.IGNORE_CASE),
        "LazyPay" to Regex("\\blazypay\\b", RegexOption.IGNORE_CASE),
        "Simpl" to Regex("\\bsimpl\\b", RegexOption.IGNORE_CASE),
        "Bajaj Finserv" to Regex("\\b(bajaj\\s*finserv|bfl|bajaj\\s*finance)\\b", RegexOption.IGNORE_CASE),
        "Tata Capital" to Regex("\\btata\\s*capital\\b", RegexOption.IGNORE_CASE),
        "HDB Financial" to Regex("\\b(hdb\\s*fin|hdbfin)\\b", RegexOption.IGNORE_CASE),
        "L&T Finance" to Regex("\\b(l&t\\s*fin|ltfs)\\b", RegexOption.IGNORE_CASE),
        "Shriram Finance" to Regex("\\bshriram\\b", RegexOption.IGNORE_CASE),
        "Cholamandalam" to Regex("\\b(cholamandalam|chola\\s*fin)\\b", RegexOption.IGNORE_CASE),
        "Muthoot Finance" to Regex("\\bmuthoot\\b", RegexOption.IGNORE_CASE),
        "Manappuram" to Regex("\\bmanappuram\\b", RegexOption.IGNORE_CASE),
        "KreditBee" to Regex("\\bkreditbee\\b", RegexOption.IGNORE_CASE),
        "Navi" to Regex("\\bnavi\\s*(finserv|loan|emi)\\b", RegexOption.IGNORE_CASE),
        "MoneyView" to Regex("\\bmoneyview\\b", RegexOption.IGNORE_CASE),
        "Fibe" to Regex("\\b(fibe|earlysalary)\\b", RegexOption.IGNORE_CASE),
        "CASHe" to Regex("\\bcashe\\b", RegexOption.IGNORE_CASE),
        "Kissht" to Regex("\\bkissht\\b", RegexOption.IGNORE_CASE),
        "Home Credit" to Regex("\\bhome\\s*credit\\b", RegexOption.IGNORE_CASE),
        "Zerodha" to Regex("\\b(zerodha|kite|coin)\\b", RegexOption.IGNORE_CASE),
        "Groww" to Regex("\\bgroww\\b", RegexOption.IGNORE_CASE),
        "Upstox" to Regex("\\bupstox\\b", RegexOption.IGNORE_CASE),
        "Angel One" to Regex("\\bangel\\s*(one|broking)\\b", RegexOption.IGNORE_CASE),
        "INDmoney" to Regex("\\bindmoney\\b", RegexOption.IGNORE_CASE),
        "MMTC-PAMP / SafeGold" to Regex("\\b(mmtc[\\-\\s]?pamp|safegold|jar\\s*app|gullak)\\b", RegexOption.IGNORE_CASE)
    )

    private val categoryRules = listOf(
        "CC Bill Payment" to Regex("\\b(credit card bill|cc bill|card payment|cred club|paid towards.*card|payment received.*card)\\b", RegexOption.IGNORE_CASE),
        "Loan & EMI" to Regex("\\b(emi|home\\s*loan|car\\s*loan|auto\\s*loan|personal\\s*loan|gold\\s*loan|bike\\s*loan|education\\s*loan|business\\s*loan|loan\\s*a/c|loan\\s*repayment|nach|ecs\\s*debit|bajaj\\s*finserv|bajaj\\s*finance|tata\\s*capital|hdbfin|muthoot|manappuram|kreditbee|moneyview|fibe|cashe|kissht|smartemi|no\\s*cost\\s*emi|installment|shriram|cholamandalam|home\\s*credit)\\b", RegexOption.IGNORE_CASE),
        "Salary" to Regex("\\b(salary|sal credit|payroll|stipend|wages)\\b", RegexOption.IGNORE_CASE),
        "Refund / Cashback" to Regex("\\b(refund|cashback|reversal|reversed)\\b", RegexOption.IGNORE_CASE),
        "Food & Dining" to Regex("\\b(swiggy|zomato|dominos|mcdonald|kfc|starbucks|cafe|coffee|restaurant|pizza|biryani|chai)\\b", RegexOption.IGNORE_CASE),
        "Groceries" to Regex("\\b(blinkit|zepto|instamart|bigbasket|dmart|jiomart|reliance smart|kirana|milk|dairy)\\b", RegexOption.IGNORE_CASE),
        "Fuel & Auto" to Regex("\\b(petrol|diesel|fuel|hpcl|bpcl|iocl|indian oil|shell|fastag|toll|parking)\\b", RegexOption.IGNORE_CASE),
        "Travel & Commute" to Regex("\\b(uber|ola|rapido|metro|irctc|makemytrip|goibibo|indigo|air india|redbus|flight|train|cab|hotel|oyo)\\b", RegexOption.IGNORE_CASE),
        "Shopping" to Regex("\\b(amazon|flipkart|myntra|ajio|meesho|nykaa|croma|reliance digital|zudio|ikea)\\b", RegexOption.IGNORE_CASE),
        "Bills & Recharge" to Regex("\\b(jio|airtel|vodafone|bsnl|recharge|broadband|electricity|bescom|tata power|gas|water bill|postpaid|dth|bbps)\\b", RegexOption.IGNORE_CASE),
        "Rent & Housing" to Regex("\\b(rent|nobroker|maintenance|society|maid)\\b", RegexOption.IGNORE_CASE),
        "Entertainment" to Regex("\\b(netflix|hotstar|prime video|spotify|youtube|bookmyshow|pvr|inox|cinema|movie)\\b", RegexOption.IGNORE_CASE),
        "Medical & Health" to Regex("\\b(apollo|pharmeasy|1mg|netmeds|medplus|hospital|clinic|doctor|pharmacy|gym)\\b", RegexOption.IGNORE_CASE),
        "Gold & Silver" to Regex("\\b(gold|digital\\s*gold|sgb|sovereign\\s*gold|silver|mmtc[\\-\\s]?pamp|safegold|jar\\s*app|gullak|gold\\s*etf|silver\\s*etf)\\b", RegexOption.IGNORE_CASE),
        "Mutual Fund & Stocks" to Regex("\\b(mutual\\s*fund|sip\\b|elss|zerodha|groww|upstox|angel\\s*one|indmoney|kuvera|cams\\b|kfintech|nav\\s*rs|allotted\\s*units|folio|demat|nse\\b|bse\\b|equity|etf\\b|ipo\\b)\\b", RegexOption.IGNORE_CASE),
        "Investment & EMI" to Regex("\\b(ppf|nps|insurance|lic|fixed\\s*deposit)\\b", RegexOption.IGNORE_CASE),
        "ATM / Cash" to Regex("\\b(atm|cash wdl|cash withdrawal)\\b", RegexOption.IGNORE_CASE)
    )

    fun parse(rawText: String, sender: String = "", source: String = "sms", timestampMs: Long = System.currentTimeMillis()): TxnRecord? {
        val text = rawText.replace(Regex("\\s+"), " ").trim()
        if (text.length < 10) return null

        val hasHardIgnore = Regex("\\b(failed|declined|unsuccessful|otp is|one time password)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)
        if (hasHardIgnore) return null
        // Future debits and collect requests are not money movement yet
        if (Regex("\\b(will be (auto[\\- ]?)?(debited|credited|deducted)|to be debited|has requested|collect request|eligible for (a |an )?(pre|loan|personal)|apply now|on your next (recharge|order|purchase))\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)) return null

        val hasStrongTxn = Regex("\\b(debited|credited|spent|withdrawn|payment received)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)
        if (!hasStrongTxn && nonTxnPatterns.any { it.containsMatchIn(text) }) return null

        val amount = extractAmount(text)
        if (amount <= 0.0) return null

        val hasTxnVerb = Regex("\\b(debited|auto[\\-\\s]?debit|nach|ecs|credited|spent|paid|received|withdrawn|purchase|charged|sent|deducted|refund|cashback|salary|upi|neft|imps|rtgs|txn|trf)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)
        if (!hasTxnVerb) return null

        val mode = detectMode("$sender $text")
        val type = detectType(text, mode)
        val bank = bankPatterns.firstOrNull { it.second.containsMatchIn("$sender $text") }?.first ?: ""
        val last4 = extractLast4(text)
        val merchant = extractMerchant(text, type)
        val category = detectCategory("$merchant $text", type)
        val ref = extractRef(text)

        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(timestampMs))
        val timeStr = SimpleDateFormat("HH:mm", Locale.US).format(Date(timestampMs))
        val isoCreated = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
            .apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(Date(timestampMs))

        val amtPaise = (amount * 100.0).roundToLong()
        val sig = if (ref.isNotEmpty()) {
            "ref:${ref.lowercase(Locale.US).takeLast(10)}:$amtPaise"
        } else {
            val cleanMerch = merchant.lowercase(Locale.US).replace(Regex("[^a-z0-9]"), "").take(12)
            "sig:$dateStr:$type:$amtPaise:$cleanMerch:$last4"
        }

        return TxnRecord(
            id = "and_${UUID.randomUUID().toString().take(8)}",
            date = dateStr,
            time = timeStr,
            type = type,
            amount = amtPaise / 100.0,
            mode = mode,
            category = category,
            merchant = merchant,
            bank = bank,
            accountLast4 = last4,
            ref = ref,
            source = source,
            signature = sig,
            rawText = text.take(280),
            createdAt = isoCreated
        )
    }

    private fun extractAmount(text: String): Double {
        val patterns = listOf(
            Regex("(?:rs\\.?|inr|₹)\\s*([0-9][0-9,]*(?:\\.\\d{1,2})?)", RegexOption.IGNORE_CASE),
            Regex("(?:debited|credited|spent|paid|received|withdrawn|sent|charged)\\s+(?:of|for|by)?\\s*(?:rs\\.?|inr|₹)?\\s*([0-9][0-9,]*(?:\\.\\d{1,2})?)", RegexOption.IGNORE_CASE)
        )
        for (re in patterns) {
            val m = re.find(text) ?: continue
            val value = m.groupValues[1].replace(",", "").toDoubleOrNull() ?: continue
            if (value > 0.0 && value < 100_000_000.0) return value
        }
        return 0.0
    }

    private fun detectMode(combined: String): String {
        val lower = combined.lowercase(Locale.US)
        return when {
            Regex("\\b(rupay\\s*credit|credit\\s*card\\s*(?:via|on|through)?\\s*upi|cc\\s*upi|tata\\s*neu.*card|kiwi.*credit)\\b").containsMatchIn(lower) -> "Credit Card"
            lower.contains("phonepe") || lower.contains("@ybl") || lower.contains("@ibl") || lower.contains("@axl") -> "PhonePe"
            lower.contains("google pay") || lower.contains("gpay") || lower.contains("paisa") || lower.contains("@ok") -> "Google Pay"
            lower.contains("paytm") || lower.contains("@pt") -> "Paytm"
            Regex("\\bcredit\\s*card\\b|\\bsbicard\\b|\\bamex\\b|\\bonecard\\b|\\bscapia\\b|avl\\s*lmt").containsMatchIn(lower) -> "Credit Card"
            Regex("spent\\s+(?:on|using)\\s+.{0,20}\\bbank\\s+card\\b").containsMatchIn(lower) -> "Credit Card"
            Regex("\\bdebit\\s*card\\b|\\bpos\\b").containsMatchIn(lower) -> "Debit Card"
            Regex("\\batm\\b|cash\\s*wdl|cash\\s*withdrawal").containsMatchIn(lower) -> "ATM Cash"
            lower.contains("upi") || lower.contains("bhim") || lower.contains("@naviaxis") || lower.contains("@superyes") || lower.contains("@jupiteraxis") -> "UPI"
            else -> "Bank Transfer"
        }
    }

    private fun detectType(text: String, mode: String): String {
        if (Regex("payment\\s+(?:of|received|credited).*(?:credit\\s*card|card\\s*(?:no|ending|xx|\\*))|(?:towards|for).*(?:credit\\s*card)|cred\\s*club|cc\\s*bill", RegexOption.IGNORE_CASE).containsMatchIn(text)) {
            return "cc_payment"
        }
        val lower = text.lowercase(Locale.US)
        if (Regex("\\byou\\s+paid\\b|\\bpaid\\s+(?:rs|inr|₹)").containsMatchIn(lower)) return "expense"
        if (Regex("\\b(?:received|credited)\\s+(?:rs|inr|₹)").containsMatchIn(lower)) return "income"
        if (Regex("debited.*credited to").containsMatchIn(lower)) return "expense"
        val creditScore = if (Regex("\\b(credited|received|deposited|refund|cashback|salary|reversal)\\b").containsMatchIn(lower)) 2 else 0
        val debitScore = if (Regex("\\b(debited|spent|paid|withdrawn|purchase|charged|sent|deducted)\\b").containsMatchIn(lower)) 2 else 0
        return when {
            creditScore > debitScore -> "income"
            debitScore > 0 -> "expense"
            mode == "Credit Card" -> "expense"
            else -> "expense"
        }
    }

    private fun extractLast4(text: String): String {
        val m = Regex("(?:card|a/c|acct|account|ac)\\s*(?:no\\.?|ending(?:\\s+with)?|xx+|\\*+)?\\s*[*xX\\-]*(\\d{4})\\b", RegexOption.IGNORE_CASE).find(text)
            ?: Regex("[xX*]{2,}(\\d{3,4})").find(text)
        return m?.groupValues?.get(1) ?: ""
    }

    private fun extractRef(text: String): String {
        return Regex("\\b(?:utr|ref(?:\\s*no\\.?)?|upi\\s*ref|rrn|txn\\s*id)[:\\s#\\-]*([a-z0-9]{6,22})", RegexOption.IGNORE_CASE)
            .find(text)?.groupValues?.get(1) ?: ""
    }

    private fun extractMerchant(text: String, type: String): String {
        val neft = Regex("\\bby\\s+NEFT[\\-\\s*]+([A-Za-z0-9 &'.\\-]{2,36}?)(?=\\s+(?:SALARY|SAL|REF|UTR|ON\\b|[.,;]|$))", RegexOption.IGNORE_CASE).find(text)
        if (neft != null && neft.groupValues[1].isNotBlank()) {
            return neft.groupValues[1].trim().split(Regex("\\s+")).joinToString(" ") { w ->
                if (w.length <= 2) w.uppercase(Locale.US) else w.lowercase(Locale.US).replaceFirstChar { it.titlecase(Locale.US) }
            }
        }
        if (type == "cc_payment") {
            return if (text.contains("cred", ignoreCase = true)) "CRED (Credit Card Bill)" else "Credit Card Bill Payment"
        }
        val vpa = Regex("credited\\s+to\\s+(?:vpa\\s+)?([a-z0-9._\\-]+)@[a-z0-9]+", RegexOption.IGNORE_CASE).find(text)
        if (vpa != null) return vpa.groupValues[1].replace(Regex("[._\\-]+"), " ").trim().replaceFirstChar { it.titlecase(Locale.US) }
        val m = Regex("\\bat\\s+([A-Za-z0-9][A-Za-z0-9 &'.\\-_]{1,36}?)(?=[.,;](?:\\s|$)|$|\\s+(?:on|via|ref|utr|upi|avl|avbl|bal|not you|if not|call|using|\\d{2}[/-]|rs\\.?|inr|₹|[.,;]|$))", RegexOption.IGNORE_CASE).find(text)
            ?: Regex("\\b(?:to|from|towards|merchant|info[:\\s]*)\\s+([A-Za-z0-9][A-Za-z0-9 &'.\\-_]{1,36}?)(?=[.,;](?:\\s|$)|$|\\s+(?:on|via|ref|utr|upi|avl|avbl|bal|not you|if not|call|from|using|at|\\d{2}[/-]|rs\\.?|inr|₹|[.,;]|$))", RegexOption.IGNORE_CASE).find(text)
        val raw = m?.groupValues?.get(1)
            ?.replace(Regex("\\b(rs|inr|account|a/c|card|bank|your|the|upi|imps|neft|ref|no|debit|credit)\\b", RegexOption.IGNORE_CASE), "")
            ?.replace(Regex("\\b[xX*]{2,}\\d{3,4}\\b"), "")
            ?.replace(Regex("[.,;:\\-]+$"), "")
            ?.replace(Regex("\\s+"), " ")
            ?.trim()
        if (!raw.isNullOrBlank() && raw.length >= 2 && !raw.all { it.isDigit() }) {
            return raw.split(" ").joinToString(" ") { w ->
                if (w.length <= 2) w.uppercase(Locale.US) else w.lowercase(Locale.US).replaceFirstChar { it.titlecase(Locale.US) }
            }
        }
        return if (type == "income") "Incoming Credit" else "Unknown Merchant"
    }

    private fun detectCategory(combined: String, type: String): String {
        if (type == "cc_payment") return "CC Bill Payment"
        for ((cat, re) in categoryRules) {
            if (cat == "Salary" && type != "income") continue
            if (cat == "Refund / Cashback" && type != "income") continue
            if (re.containsMatchIn(combined)) return cat
        }
        return if (type == "income") "Other Income" else "Other Expense"
    }
}
