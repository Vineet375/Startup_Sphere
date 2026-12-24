from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


@deconstructible
class DatabaseStorage(Storage):
    def _open(self, name, mode='rb'):
        from .models import StoredFile
        try:
            return ContentFile(bytes(StoredFile.objects.get(name=name).data), name=name)
        except StoredFile.DoesNotExist:
            raise FileNotFoundError(name)

    def _save(self, name, content):
        from .models import StoredFile
        data = b''.join(content.chunks())
        StoredFile.objects.create(name=name, data=data, size=len(data))
        return name

    def exists(self, name):
        from .models import StoredFile
        return StoredFile.objects.filter(name=name).exists()

    def size(self, name):
        from .models import StoredFile
        return StoredFile.objects.values_list('size', flat=True).get(name=name)

    def delete(self, name):
        from .models import StoredFile
        StoredFile.objects.filter(name=name).delete()

    def url(self, name):
        from django.urls import reverse
        return reverse('media', args=[name])
