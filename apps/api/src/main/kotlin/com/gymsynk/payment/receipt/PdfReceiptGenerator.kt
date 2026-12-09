package com.gymsynk.payment.receipt

import com.google.zxing.BarcodeFormat
import com.google.zxing.client.j2se.MatrixToImageWriter
import com.google.zxing.oned.Code128Writer
import com.gymsynk.common.util.orgPrefix
import com.gymsynk.location.entity.Location
import com.gymsynk.member.entity.User
import com.gymsynk.membership.entity.Membership
import com.gymsynk.organization.entity.Organization
import com.gymsynk.payment.entity.Payment
import com.itextpdf.io.font.constants.StandardFonts
import com.itextpdf.io.image.ImageDataFactory
import com.itextpdf.kernel.colors.DeviceRgb
import com.itextpdf.kernel.font.PdfFontFactory
import com.itextpdf.kernel.geom.PageSize
import com.itextpdf.kernel.pdf.PdfDocument
import com.itextpdf.kernel.pdf.PdfWriter
import com.itextpdf.kernel.pdf.canvas.PdfCanvas
import com.itextpdf.layout.Document
import com.itextpdf.layout.borders.Border
import com.itextpdf.layout.element.Cell
import com.itextpdf.layout.element.Image
import com.itextpdf.layout.element.Paragraph
import com.itextpdf.layout.element.Table
import com.itextpdf.layout.properties.HorizontalAlignment
import com.itextpdf.layout.properties.TextAlignment
import com.itextpdf.layout.properties.UnitValue
import org.springframework.stereotype.Component
import java.io.ByteArrayOutputStream
import java.text.DecimalFormat
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Component
class PdfReceiptGenerator {

    private val inkBlack = DeviceRgb(24, 24, 27)
    private val mutedGray = DeviceRgb(113, 113, 122)
    private val sawtoothGray = DeviceRgb(228, 228, 231)

    fun generate(
        org: Organization,
        location: Location?,
        member: User,
        membership: Membership,
        payment: Payment,
    ): ByteArray {
        val pageWidth = 280f
        val pageHeight = 520f
        val pageSize = PageSize(pageWidth, pageHeight)

        val out = ByteArrayOutputStream()
        val writer = PdfWriter(out)
        val pdf = PdfDocument(writer)
        val page = pdf.addNewPage(pageSize)
        drawSerratedEdges(page, pageWidth, pageHeight)

        val doc = Document(pdf, pageSize)
        doc.setMargins(26f, 20f, 26f, 20f)

        val boldFont = PdfFontFactory.createFont(StandardFonts.HELVETICA_BOLD)
        val regularFont = PdfFontFactory.createFont(StandardFonts.HELVETICA)
        val monoFont = PdfFontFactory.createFont(StandardFonts.COURIER)

        val receiptNo = receiptNumber(org, payment)
        val zone = runCatching { ZoneId.of(org.timezone) }.getOrElse { ZoneId.of("UTC") }
        val dayStr = DateTimeFormatter.ofPattern("EEEE").withZone(zone).format(payment.createdAt)
        val dateStr = DateTimeFormatter.ofPattern("dd/MM/yy").withZone(zone).format(payment.createdAt)
        val timeStr = DateTimeFormatter.ofPattern("HH:mm").withZone(zone).format(payment.createdAt)
        val amountFormatted = formatAmount(payment.currency, payment.amount.toDouble())

        // 1. Header: Organization Name + Receipt #
        doc.add(
            Paragraph(org.name.uppercase())
                .setFont(boldFont)
                .setFontSize(15f)
                .setFontColor(inkBlack)
                .setTextAlignment(TextAlignment.CENTER)
                .setMarginBottom(1f)
        )
        doc.add(
            Paragraph("${payment.paymentMethod} RECEIPT")
                .setFont(regularFont)
                .setFontSize(8.5f)
                .setFontColor(mutedGray)
                .setTextAlignment(TextAlignment.CENTER)
                .setMarginBottom(1f)
        )
        doc.add(
            Paragraph("#$receiptNo")
                .setFont(monoFont)
                .setFontSize(7.5f)
                .setFontColor(mutedGray)
                .setTextAlignment(TextAlignment.CENTER)
                .setMarginBottom(10f)
        )

        // 2. Branch Address (Left) & Date/Time (Right)
        val metaTable = Table(UnitValue.createPercentArray(floatArrayOf(58f, 42f)))
            .useAllAvailableWidth()
            .setMarginBottom(8f)

        val leftCell = Cell().setBorder(Border.NO_BORDER).setPadding(0f)
        if (location != null) {
            leftCell.add(Paragraph(location.name).setFont(boldFont).setFontSize(7.5f).setFontColor(inkBlack).setMarginBottom(1f))
            location.address?.takeIf { it.isNotBlank() }?.let {
                leftCell.add(Paragraph(it).setFont(regularFont).setFontSize(7f).setFontColor(mutedGray).setMarginBottom(1f))
            }
            val cityCountry = listOfNotNull(location.city, location.country).filter { it.isNotBlank() }.joinToString(", ")
            if (cityCountry.isNotBlank()) {
                leftCell.add(Paragraph(cityCountry).setFont(regularFont).setFontSize(7f).setFontColor(mutedGray).setMarginBottom(1f))
            }
        } else {
            leftCell.add(Paragraph(org.name).setFont(boldFont).setFontSize(7.5f).setFontColor(inkBlack))
        }

        val rightCell = Cell().setBorder(Border.NO_BORDER).setPadding(0f).setTextAlignment(TextAlignment.RIGHT)
            .add(Paragraph(dayStr).setFont(regularFont).setFontSize(7.5f).setFontColor(mutedGray).setMarginBottom(1f))
            .add(Paragraph(dateStr).setFont(regularFont).setFontSize(7.5f).setFontColor(mutedGray).setMarginBottom(1f))
            .add(Paragraph(timeStr).setFont(regularFont).setFontSize(7.5f).setFontColor(mutedGray))

        metaTable.addCell(leftCell)
        metaTable.addCell(rightCell)
        doc.add(metaTable)

        doc.add(dottedDivider(monoFont))

        // 3. Items Table
        val itemsTable = Table(UnitValue.createPercentArray(floatArrayOf(56f, 14f, 30f)))
            .useAllAvailableWidth()
            .setMarginTop(4f)
            .setMarginBottom(4f)

        listOf("DESCRIPTION", "QTY", "PRICE").forEachIndexed { idx, label ->
            val h = Cell().setBorder(Border.NO_BORDER).setPaddingBottom(5f)
                .add(Paragraph(label).setFont(boldFont).setFontSize(7f).setFontColor(inkBlack))
            if (idx == 1) h.setTextAlignment(TextAlignment.CENTER)
            if (idx == 2) h.setTextAlignment(TextAlignment.RIGHT)
            itemsTable.addCell(h)
        }

        itemsTable.addCell(
            Cell().setBorder(Border.NO_BORDER).setPaddingBottom(4f)
                .add(Paragraph(membership.plan.name).setFont(regularFont).setFontSize(8f).setFontColor(inkBlack).setMarginBottom(1f))
                .add(Paragraph("${membership.startDate} - ${membership.endDate}").setFont(regularFont).setFontSize(6.5f).setFontColor(mutedGray))
        )
        itemsTable.addCell(
            Cell().setBorder(Border.NO_BORDER).setPaddingBottom(4f).setTextAlignment(TextAlignment.CENTER)
                .add(Paragraph("1").setFont(regularFont).setFontSize(8f).setFontColor(inkBlack))
        )
        itemsTable.addCell(
            Cell().setBorder(Border.NO_BORDER).setPaddingBottom(4f).setTextAlignment(TextAlignment.RIGHT)
                .add(Paragraph(amountFormatted).setFont(regularFont).setFontSize(8f).setFontColor(inkBlack))
        )
        doc.add(itemsTable)

        doc.add(dottedDivider(monoFont))

        // 4. Totals
        val totalsTable = Table(UnitValue.createPercentArray(floatArrayOf(55f, 45f)))
            .useAllAvailableWidth()
            .setMarginTop(4f)
            .setMarginBottom(4f)

        addTotalRow(totalsTable, "SUBTOTAL", amountFormatted, regularFont, mutedGray)
        addTotalRow(totalsTable, "TOTAL", amountFormatted, boldFont, inkBlack, fontSize = 9.5f)
        doc.add(totalsTable)

        doc.add(dottedDivider(monoFont))

        // 5. Transaction & Member Details
        val txTable = Table(UnitValue.createPercentArray(floatArrayOf(45f, 55f)))
            .useAllAvailableWidth()
            .setMarginTop(4f)
            .setMarginBottom(10f)

        addDetailRow(txTable, "Member", "${member.firstName} ${member.lastName}", regularFont)
        member.memberNumber?.let { addDetailRow(txTable, "Member No", it, regularFont) }
        addDetailRow(txTable, "Transaction Id", "#${payment.id.toString().take(8).uppercase()}", regularFont)
        addDetailRow(txTable, "Payment Method", payment.paymentMethod, regularFont)
        addDetailRow(txTable, "Status", payment.paymentStatus, regularFont)
        payment.externalRef?.let { addDetailRow(txTable, "Reference", it, regularFont) }
        doc.add(txTable)

        // 6. Real Code-128 Barcode + Thank You Footer
        val barcodeBytes = generateBarcodePng(receiptNo)
        val barcodeImg = Image(ImageDataFactory.create(barcodeBytes))
            .setWidth(180f)
            .setHeight(32f)
            .setHorizontalAlignment(HorizontalAlignment.CENTER)
            .setMarginBottom(8f)
        doc.add(barcodeImg)

        doc.add(
            Paragraph("THANK YOU FOR CHOOSING US!")
                .setFont(boldFont)
                .setFontSize(8.5f)
                .setFontColor(inkBlack)
                .setTextAlignment(TextAlignment.CENTER)
        )

        doc.close()
        return out.toByteArray()
    }

    fun receiptNumber(org: Organization, payment: Payment): String =
        "${orgPrefix(org.name)}-REC-${payment.id.toString().take(8).uppercase()}"

    private fun drawSerratedEdges(page: com.itextpdf.kernel.pdf.PdfPage, width: Float, height: Float) {
        val canvas = PdfCanvas(page)
        val toothWidth = 8f
        val toothHeight = 5f
        canvas.setFillColor(sawtoothGray)

        // Top serrated edge
        var x = 0f
        while (x < width) {
            canvas.moveTo(x.toDouble(), height.toDouble())
                .lineTo((x + toothWidth / 2).toDouble(), (height - toothHeight).toDouble())
                .lineTo((x + toothWidth).toDouble(), height.toDouble())
                .closePath()
                .fill()
            x += toothWidth
        }

        // Bottom serrated edge
        x = 0f
        while (x < width) {
            canvas.moveTo(x.toDouble(), 0.0)
                .lineTo((x + toothWidth / 2).toDouble(), toothHeight.toDouble())
                .lineTo((x + toothWidth).toDouble(), 0.0)
                .closePath()
                .fill()
            x += toothWidth
        }
    }

    private fun dottedDivider(monoFont: com.itextpdf.kernel.font.PdfFont): Paragraph =
        Paragraph("• ".repeat(26).trim())
            .setFont(monoFont)
            .setFontSize(6.5f)
            .setFontColor(mutedGray)
            .setTextAlignment(TextAlignment.CENTER)
            .setMarginTop(2f)
            .setMarginBottom(2f)

    private fun addTotalRow(
        table: Table,
        label: String,
        value: String,
        font: com.itextpdf.kernel.font.PdfFont,
        color: DeviceRgb,
        fontSize: Float = 8f,
    ) {
        table.addCell(
            Cell().setBorder(Border.NO_BORDER).setPadding(1.5f).setTextAlignment(TextAlignment.RIGHT)
                .add(Paragraph(label).setFont(font).setFontSize(fontSize).setFontColor(color))
        )
        table.addCell(
            Cell().setBorder(Border.NO_BORDER).setPadding(1.5f).setTextAlignment(TextAlignment.RIGHT)
                .add(Paragraph(value).setFont(font).setFontSize(fontSize).setFontColor(color))
        )
    }

    private fun addDetailRow(
        table: Table,
        label: String,
        value: String,
        font: com.itextpdf.kernel.font.PdfFont,
    ) {
        table.addCell(
            Cell().setBorder(Border.NO_BORDER).setPadding(1.5f)
                .add(Paragraph(label).setFont(font).setFontSize(7.5f).setFontColor(mutedGray))
        )
        table.addCell(
            Cell().setBorder(Border.NO_BORDER).setPadding(1.5f).setTextAlignment(TextAlignment.RIGHT)
                .add(Paragraph(value).setFont(font).setFontSize(7.5f).setFontColor(inkBlack))
        )
    }

    private fun generateBarcodePng(content: String): ByteArray {
        val bitMatrix = Code128Writer().encode(content, BarcodeFormat.CODE_128, 360, 64)
        val out = ByteArrayOutputStream()
        MatrixToImageWriter.writeToStream(bitMatrix, "PNG", out)
        return out.toByteArray()
    }

    private fun formatAmount(currency: String, amount: Double): String {
        val symbol = if (currency.uppercase() == "NGN") "NGN " else "$currency "
        return "$symbol${DecimalFormat("#,##0.00").format(amount)}"
    }
}
