'use strict'

const {test} = require('node:test')
const {execFileSync} = require('node:child_process')
const {strict: assert} = require('node:assert')

test('legacy calls only discard a complete, unused v5 metering extension', () => {
  const result = execFileSync('php', ['-r', String.raw`
    namespace ThinkBeyond;
    require 'installer.php';
    function check(bool $ok, string $message): void {
        if (!$ok) throw new \DomainException($message);
    }
    $all = ['compute_group', 'compute_upstream', 'compute_points', 'compute_rule'];
    function readCalls(array $extra, int $version = 5, ?string $used = null): array {
        $db = new \Pdo\Sqlite('sqlite::memory:');
        $db->exec('CREATE TABLE calls(attempt INTEGER, id INTEGER)');
        foreach ($extra as $name) $db->exec("ALTER TABLE calls ADD COLUMN $name");
        $db->exec('INSERT INTO calls(attempt,id) VALUES (2,7),(3,8)');
        if ($used) $db->exec("UPDATE calls SET $used=0 WHERE id=8");
        [$columns, $rows] = legacyRows($db, 'calls', ['id','attempt'], $version);
        return array_map(fn($row) => array_combine($columns, $row), $rows->fetchAll(\PDO::FETCH_NUM));
    }
    $cases = [[$all, 4], [array_slice($all, 1), 5], [['unexpected'], 5], [[...$all, 'unexpected'], 5]];
    foreach ($all as $column) $cases[] = [$all, 5, $column];
    foreach ($cases as $case) {
        try { readCalls(...$case); } catch (\DomainException $e) { continue; }
        throw new \LogicException('unexpected import');
    }
    echo json_encode([readCalls([]), readCalls(array_reverse($all))], JSON_THROW_ON_ERROR);
  `], {cwd: __dirname, encoding: 'utf8'})
  const expected = [{id: 7, attempt: 2}, {id: 8, attempt: 3}]
  assert.deepEqual(JSON.parse(result), [expected, expected])
})
