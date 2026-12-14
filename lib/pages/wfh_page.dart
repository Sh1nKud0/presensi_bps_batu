import 'package:flutter/material.dart';

import '../services/admin_request_history.dart';
import '../services/app_data.dart';
import '../theme/app_theme.dart';

/// Peserta mengajukan WFH hari ini; admin menyetujui atau menolaknya.
class WfhPage extends StatelessWidget {
  final bool isAdmin;
  const WfhPage({super.key, this.isAdmin = false});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('WFH')),
    body: WfhContent(isAdmin: isAdmin),
  );
}

class WfhContent extends StatefulWidget {
  final bool isAdmin;
  final VoidCallback? onDecided;
  const WfhContent({super.key, this.isAdmin = false, this.onDecided});

  @override
  State<WfhContent> createState() => _WfhContentState();
}

class _WfhContentState extends State<WfhContent> {
  final _keterangan = TextEditingController();
  List<Map<String, dynamic>> _rows = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _keterangan.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final rows = await appData.requests(
        'wfh',
        admin: widget.isAdmin,
        status: widget.isAdmin ? 'menunggu' : null,
      );
      if (mounted) {
        setState(() {
          _rows = rows;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = 'Gagal memuat WFH: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _run(Future<void> Function() action, String success) async {
    if (_busy) return;
    setState(() => _busy = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await action();
      messenger.showSnackBar(SnackBar(content: Text(success)));
      await _load();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    final text = _keterangan.text.trim();
    if (text.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Keterangan wajib diisi.')),
      );
      return;
    }
    await _run(() async {
      await appData.submitRequest('wfh', {'keterangan': text}, null);
      _keterangan.clear();
    }, 'Pengajuan WFH terkirim. Menunggu persetujuan admin.');
  }

  Future<void> _decide(String id, bool approve) async {
    String? reason;
    if (!approve) {
      var input = '';
      reason = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Alasan penolakan'),
          content: TextField(
            maxLength: 1000,
            maxLines: 3,
            onChanged: (value) => input = value,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Batal'),
            ),
            TextButton(
              onPressed: () {
                if (input.trim().length >= 3) {
                  Navigator.pop(context, input.trim());
                }
              },
              child: const Text('Tolak'),
            ),
          ],
        ),
      );
      if (reason == null || !mounted) return;
    }
    await _run(() async {
      await appData.decide('wfh', id, approve, reason: reason);
      widget.onDecided?.call();
    }, approve ? 'WFH disetujui.' : 'WFH ditolak.');
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (!widget.isAdmin) ...[
            const Text(
              'WFH berlaku untuk hari ini. Setelah disetujui admin, Anda '
              'langsung tercatat hadir tanpa presensi GPS.',
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _keterangan,
              maxLength: 1000,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Keterangan'),
            ),
            ElevatedButton(
              onPressed: _busy ? null : _submit,
              child: const Text('Ajukan WFH hari ini'),
            ),
            const SizedBox(height: 16),
          ],
          if (_error != null)
            Text(_error!, style: TextStyle(color: context.appColors.error))
          else if (_rows.isEmpty)
            Text(
              widget.isAdmin
                  ? 'Tidak ada pengajuan WFH yang menunggu'
                  : 'Belum ada pengajuan WFH',
            ),
          for (final row in _rows) _card(row),
        ],
      ),
    );
  }

  Widget _card(Map<String, dynamic> row) {
    final status = row['status_persetujuan'] as String;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (widget.isAdmin)
              Text(
                row['nama_lengkap'] ?? 'Peserta',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
            Text('${historyDate(row['tanggal'] as String)} • $status'),
            Text(row['keterangan'] ?? '-'),
            if (row['alasan_penolakan'] != null)
              Text('Alasan ditolak: ${row['alasan_penolakan']}'),
            if (widget.isAdmin && status == 'menunggu') ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _busy
                          ? null
                          : () => _decide(row['id'] as String, false),
                      child: const Text('Tolak'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: _busy
                          ? null
                          : () => _decide(row['id'] as String, true),
                      child: const Text('Setujui'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
