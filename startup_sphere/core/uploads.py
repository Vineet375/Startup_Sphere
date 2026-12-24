from pathlib import Path
from zipfile import ZipFile, BadZipFile
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile


def validate_attachment(upload):
    if not isinstance(upload, UploadedFile):
        return upload
    if upload.size > 5 * 1024 * 1024:
        raise ValidationError('Choose a file smaller than 5 MB.')
    ext = Path(upload.name).suffix.lower()
    header = upload.read(8)
    upload.seek(0)
    valid = False
    try:
        if ext == '.pdf':
            valid = header.startswith(b'%PDF-')
        elif ext in ('.doc', '.xls', '.ppt'):
            valid = header == bytes.fromhex('d0cf11e0a1b11ae1')
        elif ext in ('.docx', '.xlsx', '.pptx'):
            part = {'.docx':'word/document.xml', '.xlsx':'xl/workbook.xml',
                    '.pptx':'ppt/presentation.xml'}[ext]
            with ZipFile(upload) as archive:
                valid = part in archive.namelist() and '[Content_Types].xml' in archive.namelist()
        else:
            return upload  # The model reports the allowed extensions.
    except BadZipFile:
        valid = False
    finally:
        upload.seek(0)
    if not valid:
        raise ValidationError('File contents do not match the chosen document format.')
    return upload


def validate_image(image):
    if isinstance(image, UploadedFile) and (
        image.size > 8 * 1024 * 1024 or image.image.format not in ('PNG','JPEG','WEBP','GIF')
        or image.image.width * image.image.height > 20000000
    ):
        raise ValidationError('Use a PNG, JPEG, GIF or WebP image up to 8 MB and 20 megapixels.')
    return image
