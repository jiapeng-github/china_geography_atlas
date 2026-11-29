enum Place { china, jiangsu, nanjing, oldtown, lake, temple, gate }

extension Guide on Place {
  String get title => ['中国', '江苏省', '南京市', '南京老城', '玄武湖', '夫子庙', '中华门'][index];
  String get hint => [
    '我们的家，在这里',
    '看地图，找南京',
    '看地图，找老城',
    '湖、老街和城门',
    '湖水里的五个洲',
    '秦淮河边的街区',
    '从上面看看古城门',
  ][index];
  String get question => [
    '大河从哪里来？',
    '小船从哪里过？',
    '湖边有什么？',
    '老城里的三个地方',
    '湖里怎么有小岛？',
    '“夫子”是谁？',
    '门里怎么还有门？',
  ][index];
  String get story => [
    '高山上的水，一路流下山。小溪汇成河，长江向东流，最后流进大海。',
    '小船能从桥洞里穿过去。江苏有长江，也有大运河，人们沿着水道运送货物。',
    '南京的玄武湖边有城墙。往东看是钟山，向南走，就能到秦淮河边的老街。',
    '点一个地名，看看它的故事。',
    '湖水中露出的陆地，叫洲（zhōu）。玄武湖里有五个洲，桥和堤把它们连起来。',
    '这里的夫子指孔子，一位古代的老师。夫子庙就在秦淮河边。到了灯会，河岸旁还会亮起各式各样的彩灯。',
    '走过一道门，前面是个院子。抬头看，四周全是高高的墙。这样的地方叫作瓮（wèng）城。',
  ][index];
  String get image =>
      'assets/atlas/${this == Place.lake ? "nanjing" : name}.webp';
  bool get landmark => index >= 4;
  List<Place> get path => [
    Place.china,
    if (index > 0) Place.jiangsu,
    if (index > 1) Place.nanjing,
    if (index > 2) Place.oldtown,
    if (landmark) this,
  ];
  String get location => switch (this) {
    Place.lake => '玄武湖在南京老城北边，西岸紧邻城墙。',
    Place.temple => '夫子庙在南京老城南边，中华门的东北方。',
    _ => '中华门在南京老城南边，靠近秦淮河。',
  };
}
