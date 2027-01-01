import io
import re
import sys

from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, StreamObject

MAX_BYTES = 5 * 1024 * 1024
MAX_OBJECTS = 30000
HKP_PREVIEW_TITLES = {
    'Interne HKP-Vorschau - kein amtlicher Vordruck',
    'Prüfexemplar 3c - kein amtlicher Vordruck',
    'Interne A4-Feldprobe 3d - Seiten 1 und 2',
    'Interne A4-Feldprobe 3d - Seiten 1 bis 3',
}
HKP_PREVIEW_HEADING = re.compile(r'(?:INTERNE VORSCHAU|PRÜFEXEMPLAR)\s*[-–·]\s*KEIN AMTLICHER VORDRUCK')
BLOCKED_KEYS = {
    "/AA", "/JS", "/JavaScript", "/EmbeddedFiles", "/EF", "/AF", "/XFA", "/RichMediaContent", "/RichMediaSettings",
}
BLOCKED_TYPES = {"/EmbeddedFile", "/Filespec", "/FileAttachment", "/3D", "/RichMedia", "/Movie", "/Sound", "/Screen"}
BLOCKED_ACTIONS = {
    "/JavaScript", "/Launch", "/SubmitForm", "/ImportData", "/Rendition", "/GoToE", "/GoToR",
    "/URI", "/Movie", "/Sound", "/SetOCGState",
}


class ActivePdf(Exception):
    pass


def is_name(value, choices):
    return isinstance(value, str) and value in choices


def inspect_document(content, reject_hkp_preview=False):
    if not content.startswith(b"%PDF-") or not content.rstrip(b" \t\r\n\x00").endswith(b"%%EOF"):
        raise ValueError("invalid PDF framing")
    reader = PdfReader(io.BytesIO(content), strict=True, xref_stream_maximum_entries=MAX_OBJECTS,
                       xref_rebuild_maximum_entries=MAX_OBJECTS)
    if reader.is_encrypted:
        return "locked"
    if reject_hkp_preview:
        metadata = reader.metadata
        if metadata and (metadata.subject == 'Praxiszimmer/HKP/Pruefausgabe/v1' or metadata.title in HKP_PREVIEW_TITLES):
            return 'hkp-preview'
    pending = [reader.trailer]
    visited = set()
    processed = 0
    while pending:
        node = pending.pop()
        processed += 1
        if processed > MAX_OBJECTS:
            return "limit"
        if isinstance(node, IndirectObject):
            key = (node.generation, node.idnum)
            if key not in visited:
                visited.add(key)
                pending.append(node.get_object())
            continue
        if isinstance(node, DictionaryObject):
            if BLOCKED_KEYS.intersection(node) or (isinstance(node, StreamObject) and "/F" in node):
                raise ActivePdf()
            if any(is_name(node.get(key), BLOCKED_TYPES) for key in ("/Type", "/Subtype")):
                raise ActivePdf()
            if is_name(node.get("/S"), BLOCKED_ACTIONS):
                raise ActivePdf()
            for name in ("/A", "/OpenAction"):
                if name in node:
                    action = node[name]
                    local = isinstance(action, DictionaryObject) and action.get("/S") == "/GoTo"
                    if not local and not (name == "/OpenAction" and isinstance(action, ArrayObject)):
                        raise ActivePdf()
            pending.extend(node.values())
        elif isinstance(node, ArrayObject):
            pending.extend(node)
        if len(pending) > MAX_OBJECTS:
            return "limit"
    count = len(reader.pages)
    if not 1 <= count <= 150:
        return "limit"
    # All HKP preview modes mark the first page, including exported pages without document metadata.
    if reject_hkp_preview and HKP_PREVIEW_HEADING.search(reader.pages[0].extract_text().upper()):
        return 'hkp-preview'
    return count


def main():
    if sys.platform != "win32":
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
    content = sys.stdin.buffer.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        return "limit"
    try:
        return inspect_document(content, '--reject-hkp-preview' in sys.argv[1:])
    except ActivePdf:
        return "active"
    except Exception:
        return "invalid"


print(main())
